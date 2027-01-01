package net.cozic.joplin.mediastore;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.os.Build;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Android equivalent of the PC "Rotate left/right 90°" image menu action.
 * Rotates the decoded pixels, bakes in the JPEG EXIF orientation first, and
 * writes a new file in the original format (PNG lossless, JPEG/WebP quality
 * 92, matching the desktop patch). Animated WebP is rejected.
 */
final class ImageRotator {
  static final class Result {
    boolean rotated = false;
    String reason = "";
    int width = 0;
    int height = 0;
    int outWidth = 0;
    int outHeight = 0;
    long bytes = 0;
    String format = "";
  }

  private ImageRotator() {}

  private static void readFully(InputStream in, byte[] buffer) throws IOException {
    int offset = 0;
    while (offset < buffer.length) {
      int read = in.read(buffer, offset, buffer.length - offset);
      if (read < 0) throw new IOException("Unexpected end of file");
      offset += read;
    }
  }

  private static String formatFromMagic(File file) throws IOException {
    byte[] head = new byte[16];
    int n;
    try (InputStream in = new FileInputStream(file)) {
      n = in.read(head);
    }
    if (n >= 3 && (head[0] & 0xFF) == 0xFF && (head[1] & 0xFF) == 0xD8 && (head[2] & 0xFF) == 0xFF) {
      return "JPEG";
    }
    if (n >= 8 && (head[0] & 0xFF) == 0x89 && head[1] == 0x50 && head[2] == 0x4E && head[3] == 0x47
        && head[4] == 0x0D && head[5] == 0x0A && head[6] == 0x1A && head[7] == 0x0A) {
      return "PNG";
    }
    if (n >= 12 && head[0] == 'R' && head[1] == 'I' && head[2] == 'F' && head[3] == 'F'
        && head[8] == 'W' && head[9] == 'E' && head[10] == 'B' && head[11] == 'P') {
      return "WEBP";
    }
    return "";
  }

  private static void skipFully(InputStream in, long count) throws IOException {
    long remaining = count;
    while (remaining > 0) {
      long skipped = in.skip(remaining);
      if (skipped <= 0) {
        if (in.read() < 0) return;
        skipped = 1;
      }
      remaining -= skipped;
    }
  }

  private static boolean isAnimatedWebp(File file) throws IOException {
    try (InputStream in = new FileInputStream(file)) {
      byte[] header = new byte[12];
      readFully(in, header);
      while (true) {
        byte[] chunk = new byte[8];
        int offset = 0;
        while (offset < 8) {
          int read = in.read(chunk, offset, 8 - offset);
          if (read < 0) return false;
          offset += read;
        }
        String type = new String(chunk, 0, 4, "US-ASCII");
        if ("ANIM".equals(type) || "ANMF".equals(type)) return true;
        if ("VP8X".equals(type)) {
          byte[] flags = new byte[1];
          int read = in.read(flags);
          if (read == 1) {
            // VP8X flag bit 1 (0x02) marks an animated WebP.
            if ((flags[0] & 0x02) != 0) return true;
          }
          // Re-skip the flags byte plus the remaining payload of the chunk.
          long size = (chunk[4] & 0xFFL) | ((chunk[5] & 0xFFL) << 8)
              | ((chunk[6] & 0xFFL) << 16) | ((chunk[7] & 0xFFL) << 24);
          skipFully(in, Math.max(0, size - 1) + (size & 1));
          continue;
        }
        long size = (chunk[4] & 0xFFL) | ((chunk[5] & 0xFFL) << 8)
            | ((chunk[6] & 0xFFL) << 16) | ((chunk[7] & 0xFFL) << 24);
        skipFully(in, size + (size & 1));
      }
    }
  }

  private static int readInt(InputStream in) throws IOException {
    int b0 = in.read();
    int b1 = in.read();
    int b2 = in.read();
    int b3 = in.read();
    if ((b0 | b1 | b2 | b3) < 0) return -1;
    return (b0 << 24) | (b1 << 16) | (b2 << 8) | b3;
  }

  private static boolean isAnimatedPng(File file) throws IOException {
    // APNG keeps an acTL chunk before the first IDAT.
    try (InputStream in = new FileInputStream(file)) {
      byte[] signature = new byte[8];
      readFully(in, signature);
      while (true) {
        int length = readInt(in);
        if (length < 0) return false;
        byte[] typeBytes = new byte[4];
        readFully(in, typeBytes);
        String type = new String(typeBytes, "US-ASCII");
        if ("acTL".equals(type)) return true;
        if ("IDAT".equals(type) || "IEND".equals(type)) return false;
        skipFully(in, (long) length + 4L);
      }
    }
  }

  private static int readExifOrientation(File file) {
    try {
      ExifInterface exif = new ExifInterface(file.getAbsolutePath());
      return exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
    } catch (Throwable ignored) {
      return ExifInterface.ORIENTATION_NORMAL;
    }
  }

  private static Matrix orientationMatrix(int orientation) {
    Matrix matrix = new Matrix();
    switch (orientation) {
      case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:
        matrix.setScale(-1, 1);
        break;
      case ExifInterface.ORIENTATION_ROTATE_180:
        matrix.setRotate(180);
        break;
      case ExifInterface.ORIENTATION_FLIP_VERTICAL:
        matrix.setScale(1, -1);
        break;
      case ExifInterface.ORIENTATION_TRANSPOSE:
        matrix.setRotate(90);
        matrix.postScale(-1, 1);
        break;
      case ExifInterface.ORIENTATION_ROTATE_90:
        matrix.setRotate(90);
        break;
      case ExifInterface.ORIENTATION_TRANSVERSE:
        matrix.setRotate(270);
        matrix.postScale(-1, 1);
        break;
      case ExifInterface.ORIENTATION_ROTATE_270:
        matrix.setRotate(270);
        break;
      default:
        return null;
    }
    return matrix;
  }

  static Result rotate(File src, File dst, boolean clockwise) {
    Result result = new Result();
    Bitmap decoded = null;
    Bitmap oriented = null;
    Bitmap rotated = null;
    try {
      String format = formatFromMagic(src);
      result.format = format;
      if (!"JPEG".equals(format) && !"PNG".equals(format) && !"WEBP".equals(format)) {
        result.reason = "format";
        return result;
      }
      if ("WEBP".equals(format) && isAnimatedWebp(src)) {
        result.reason = "animated";
        return result;
      }
      if ("PNG".equals(format) && isAnimatedPng(src)) {
        result.reason = "animated";
        return result;
      }

      BitmapFactory.Options options = new BitmapFactory.Options();
      options.inPreferredConfig = Bitmap.Config.ARGB_8888;
      decoded = BitmapFactory.decodeFile(src.getAbsolutePath(), options);
      if (decoded == null) {
        result.reason = "decode-failed";
        return result;
      }
      result.width = decoded.getWidth();
      result.height = decoded.getHeight();

      oriented = decoded;
      if ("JPEG".equals(format)) {
        Matrix orientation = orientationMatrix(readExifOrientation(src));
        if (orientation != null) {
          oriented = Bitmap.createBitmap(decoded, 0, 0, decoded.getWidth(), decoded.getHeight(), orientation, true);
        }
      }

      Matrix rotation = new Matrix();
      rotation.setRotate(clockwise ? 90 : 270);
      rotated = Bitmap.createBitmap(oriented, 0, 0, oriented.getWidth(), oriented.getHeight(), rotation, true);
      result.outWidth = rotated.getWidth();
      result.outHeight = rotated.getHeight();

      Bitmap.CompressFormat compressFormat;
      int quality;
      if ("PNG".equals(format)) {
        compressFormat = Bitmap.CompressFormat.PNG;
        quality = 100;
      } else if ("JPEG".equals(format)) {
        compressFormat = Bitmap.CompressFormat.JPEG;
        quality = 92;
      } else {
        compressFormat = Build.VERSION.SDK_INT >= 30
            ? Bitmap.CompressFormat.WEBP_LOSSY
            : Bitmap.CompressFormat.WEBP;
        quality = 92;
      }

      File parent = dst.getParentFile();
      if (parent != null && !parent.exists()) parent.mkdirs();
      File tmp = new File(dst.getAbsolutePath() + ".tmp");
      boolean encoded;
      try (FileOutputStream fos = new FileOutputStream(tmp)) {
        encoded = rotated.compress(compressFormat, quality, fos);
      }
      if (!encoded || tmp.length() == 0) {
        tmp.delete();
        result.reason = "encode-failed";
        return result;
      }
      if (dst.exists() && !dst.delete()) {
        tmp.delete();
        result.reason = "replace-failed";
        return result;
      }
      if (!tmp.renameTo(dst)) {
        tmp.delete();
        result.reason = "write-failed";
        return result;
      }
      result.bytes = dst.length();
      result.rotated = true;
      result.reason = "ok";
      return result;
    } catch (OutOfMemoryError error) {
      result.reason = "out-of-memory";
      return result;
    } catch (Throwable error) {
      result.reason = "error:" + error.getClass().getSimpleName();
      return result;
    } finally {
      if (rotated != null && rotated != oriented && rotated != decoded) rotated.recycle();
      if (oriented != null && oriented != decoded) oriented.recycle();
      if (decoded != null) decoded.recycle();
    }
  }
}
