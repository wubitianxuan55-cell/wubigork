package com.gaea.shell;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Hands a cached update package to the system installer. Android 7+ refuses file:// URIs
 * across apps, so the installer is given a content:// URI that this provider answers: only
 * a name that is a package really sitting in the update cache is served, read-only.
 */
public class UpdateFileProvider extends ContentProvider {
  @Override public boolean onCreate() {
    return true;
  }

  @Override public String getType(Uri uri) {
    return GaeaUpdate.MIME;
  }

  @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    if (!"r".equals(mode)) throw new FileNotFoundException("read only");
    File file = GaeaUpdate.cachedPackage(getContext(), uri.getLastPathSegment());
    if (file == null) throw new FileNotFoundException("no cached package with that name");
    return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
  }

  @Override public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
    return null;
  }

  @Override public Uri insert(Uri uri, ContentValues values) {
    return null;
  }

  @Override public int delete(Uri uri, String selection, String[] selectionArgs) {
    return 0;
  }

  @Override public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
    return 0;
  }
}
