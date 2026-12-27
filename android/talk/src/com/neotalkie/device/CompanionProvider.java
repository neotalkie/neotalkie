package com.neotalkie.device;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import org.json.*;

public final class CompanionProvider extends ContentProvider {
  static final Uri CONFIG_URI = Uri.parse("content://com.neotalkie.talk.management/config");

  public boolean onCreate(){return true;}
  public Bundle call(String method,String arg,Bundle extras){
    Context c=getContext();
    c.enforceCallingPermission("com.neotalkie.launcher.permission.CONTROL","device management");
    Bundle out=new Bundle();
    try{
      JSONObject data=new JSONObject(extras.getString("data")),result;
      switch(method){
        case "info":result=CompanionConfig.publicInfo(CompanionConfig.read(c), data.optBoolean("includeKey", false));break;
        case "save":
          result=CompanionConfig.save(c,data);
          if (!result.has("error")) {
            c.getContentResolver().notifyChange(CONFIG_URI, null);
            if (!data.optBoolean("silent", false)) SyncBeep.play();
          }
          break;
        case "records":
          result=RecentTurns.get(c).list(
              data.optLong("afterId", 0),
              data.optLong("beforeId", data.optLong("before", 0)),
              data.optInt("limit", 5));
          break;
        default:throw new IllegalArgumentException();
      }
      out.putString("result",result.toString());
    }catch(Exception e){
      out.putString("result","{\"error\":\"设备无法完成操作，请检查参数或重新连接\"}");
    }
    return out;
  }
  public Cursor query(Uri u,String[] p,String s,String[] a,String o){throw new UnsupportedOperationException();}
  public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
  public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
  public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
  public String getType(Uri u){return null;}
}
