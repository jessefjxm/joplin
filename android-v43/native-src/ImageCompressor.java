package net.cozic.joplin.mediastore;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.os.Build;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Insert-time equivalent of the PC AutoCompress watcher: JPEG/PNG -> lossy
 * WebP q85, no resizing, alpha preserved, only accepted when it saves >= 5%.
 * Animated images, other formats and failed decodes are left untouched.
 */
final class ImageCompressor {
  static final class Result {
    boolean compressed = false;
    String reason = "";
    long origBytes = 0;
    long newBytes = 0;
    int width = 0;
    int height = 0;
    int outWidth = 0;
    int outHeight = 0;
  }

  private ImageCompressor() {}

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
    return "";
  }

  private static void readFully(InputStream in, byte[] buffer) throws IOException {
    int offset = 0;
    while (offset < buffer.length) {
      int read = in.read(buffer, offset, buffer.length - offset);
      if (read < 0) throw new IOException("Unexpected end of PNG");
      offset += read;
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
        long toSkip = (long) length + 4L;
        while (toSkip > 0) {
          long skipped = in.skip(toSkip);
          if (skipped <= 0) {
            if (in.read() < 0) return false;
            skipped = 1;
          }
          toSkip -= skipped;
        }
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

  static Result compress(File src, File dst, int quality) {
    Result result = new Result();
    try {
      result.origBytes = src.length();
    } catch (Throwable ignored) {
      result.reason = "stat";
      return result;
    }

    Bitmap decoded = null;
    Bitmap oriented = null;
    try {
      String format = formatFromMagic(src);
      if (!"JPEG".equals(format) && !"PNG".equals(format)) {
        result.reason = "format";
        return result;
      }
      if ("PNG".equals(format) && isAnimatedPng(src)) {
        result.reason = "animated";
        return result;
      }

      BitmapFactory.Options bounds = new BitmapFactory.Options();
      bounds.inJustDecodeBounds = true;
      BitmapFactory.decodeFile(src.getAbsolutePath(), bounds);
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
        result.reason = "decode-bounds";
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
        Matrix matrix = orientationMatrix(readExifOrientation(src));
        if (matrix != null) {
          oriented = Bitmap.createBitmap(decoded, 0, 0, decoded.getWidth(), decoded.getHeight(), matrix, true);
        }
      }

      ByteArrayOutputStream buffer = new ByteArrayOutputStream(Math.max(1024, (int) (result.origBytes / 2)));
      Bitmap.CompressFormat compressFormat = Build.VERSION.SDK_INT >= 30
          ? Bitmap.CompressFormat.WEBP_LOSSY
          : Bitmap.CompressFormat.WEBP;
      boolean encoded = oriented.compress(compressFormat, quality, buffer);
      if (!encoded || buffer.size() == 0) {
        result.reason = "encode-failed";
        return result;
      }
      result.newBytes = buffer.size();
      if ((double) result.newBytes >= (double) result.origBytes * 0.95d) {
        result.reason = "not-smaller-enough";
        return result;
      }

      File parent = dst.getParentFile();
      if (parent != null && !parent.exists()) parent.mkdirs();
      File tmp = new File(dst.getAbsolutePath() + ".tmp");
      try (FileOutputStream fos = new FileOutputStream(tmp)) {
        buffer.writeTo(fos);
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
      result.compressed = true;
      result.reason = "ok";
      result.outWidth = oriented.getWidth();
      result.outHeight = oriented.getHeight();
      return result;
    } catch (OutOfMemoryError error) {
      result.reason = "out-of-memory";
      return result;
    } catch (Throwable error) {
      result.reason = "error:" + error.getClass().getSimpleName();
      return result;
    } finally {
      if (oriented != null && oriented != decoded) oriented.recycle();
      if (decoded != null) decoded.recycle();
    }
  }
}
