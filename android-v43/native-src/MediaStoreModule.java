package net.cozic.joplin.mediastore;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Log;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;

public class MediaStoreModule extends ReactContextBaseJavaModule {
  public MediaStoreModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return "JoplinMediaStore";
  }

  @ReactMethod
  public void getImages(Promise promise) {
    Cursor cursor = null;
    try {
      ContentResolver resolver = getReactApplicationContext().getContentResolver();
      Uri collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
      String[] projection = new String[] {
        MediaStore.Images.Media._ID,
        MediaStore.Images.Media.DISPLAY_NAME,
        MediaStore.Images.Media.DATE_MODIFIED,
        MediaStore.Images.Media.SIZE,
        MediaStore.Images.Media.MIME_TYPE,
      };
      cursor = resolver.query(
        collection,
        projection,
        MediaStore.Images.Media.SIZE + " > 0",
        null,
        MediaStore.Images.Media.DATE_MODIFIED + " DESC"
      );
      WritableArray result = Arguments.createArray();
      Log.i("JoplinMediaStore", "getImages called");
      if (cursor != null) {
        while (cursor.moveToNext()) {
          long id = cursor.getLong(0);
          String name = cursor.getString(1);
          long modifiedSeconds = cursor.getLong(2);
          long size = cursor.getLong(3);
          String mime = cursor.getString(4);
          if (mime == null || !mime.startsWith("image/")) continue;
          WritableMap item = Arguments.createMap();
          item.putString("uri", ContentUris.withAppendedId(collection, id).toString());
          item.putString("name", name == null ? "" : name);
          item.putDouble("mtime", modifiedSeconds * 1000L);
          item.putDouble("size", size);
          result.pushMap(item);
        }
      }
      promise.resolve(result);
    } catch (Exception error) {
      promise.reject("MEDIASTORE_QUERY_FAILED", error.getMessage(), error);
    } finally {
      if (cursor != null) cursor.close();
    }
  }

  @ReactMethod
  public void copyToCache(String uriString, String name, Promise promise) {
    try {
      Uri uri = Uri.parse(uriString);
      ContentResolver resolver = getReactApplicationContext().getContentResolver();
      File directory = new File(getReactApplicationContext().getCacheDir(), "image-picker-media");
      if (!directory.exists() && !directory.mkdirs()) {
        throw new IllegalStateException("Could not create image cache directory");
      }
      String safeName = name == null ? "image" : name.replaceAll("[^A-Za-z0-9._-]", "_");
      File destination = new File(directory, UUID.randomUUID().toString() + "_" + safeName);
      try (
        InputStream input = resolver.openInputStream(uri);
        OutputStream output = new FileOutputStream(destination)
      ) {
        if (input == null) throw new IllegalStateException("Could not open " + uri);
        byte[] buffer = new byte[64 * 1024];
        int read;
        while ((read = input.read(buffer)) > 0) output.write(buffer, 0, read);
      }
      Log.i("JoplinMediaStore", "copyToCache " + uriString + " -> " + destination.getAbsolutePath());
      promise.resolve(Uri.fromFile(destination).toString());
    } catch (Exception error) {
      promise.reject("MEDIASTORE_COPY_FAILED", error.getMessage(), error);
    }
  }

  // Returns {compressed, reason, path, origBytes, newBytes, width, height, outWidth, outHeight}.
  // The output file is only written when it is a valid WebP at least 5% smaller than the input.
  @ReactMethod
  public void compressImageToWebp(String inputPath, String outputPath, int quality, Promise promise) {
    try {
      ImageCompressor.Result result = ImageCompressor.compress(toFile(inputPath), toFile(outputPath), quality);
      WritableMap map = Arguments.createMap();
      map.putBoolean("compressed", result.compressed);
      map.putString("reason", result.reason);
      map.putString("path", outputPath);
      map.putDouble("origBytes", result.origBytes);
      map.putDouble("newBytes", result.newBytes);
      map.putDouble("width", result.width);
      map.putDouble("height", result.height);
      map.putDouble("outWidth", result.outWidth);
      map.putDouble("outHeight", result.outHeight);
      Log.i("JoplinMediaStore", "compressImageToWebp " + result.reason + " orig=" + result.origBytes
          + " new=" + result.newBytes + " " + result.width + "x" + result.height
          + " -> " + result.outWidth + "x" + result.outHeight);
      promise.resolve(map);
    } catch (Exception error) {
      promise.reject("IMAGE_COMPRESS_FAILED", error.getMessage(), error);
    }
  }

  private static File toFile(String path) {
    if (path != null && path.startsWith("file://")) {
      return new File(Uri.parse(path).getPath());
    }
    return new File(path);
  }
}
