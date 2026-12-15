package com.neotalkie.device;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.util.*;
import org.json.*;

/** config.json also accepts the original ADB provisioning format. */
final class CompanionConfig {
  private static AtomicFile file(Context c){return new AtomicFile(new File(c.getFilesDir(),"config.json"));}
  static synchronized JSONObject read(Context c)throws Exception{
    JSONObject o;
    try(InputStream stream=file(c).openRead()){o=new JSONObject(Config.read(stream));}
    catch(FileNotFoundException e){o=new JSONObject().put("apiMode",ApiMode.PAYG);}
    // Do not authorize metered requests using credentials from a former plan.
    if ("agent_plan".equals(o.optString("apiMode"))) {
      o.put("apiMode",ApiMode.PAYG).put("model","");
      o.remove("arkApiKey");
      o.remove("speechApiKey");
    }
    if(!ApiMode.isValid(o.optString("apiMode")))throw new JSONException("apiMode");
    o.remove("agentPlanApiKey");
    o.remove("apiKey");
    if(!o.has("channels")){
      JSONObject ch=new JSONObject().put("id","ch-01").put("name",UiContract.T_DEFAULT_CHANNEL)
          .put("speaker",o.optString("speaker","")).put("contextMin",5)
          .put("systemPrompt","");
      o.put("channels",new JSONArray().put(ch)).put("activeChannelId","ch-01").put("version",0);
    }
    JSONArray channels = o.getJSONArray("channels");
    // Older configurations copied the former built-in text into the editable field.
    String legacyPrompt = "你是通过对讲机交流的中文语音助手。先直接回答问题，通常只说一到三句，尽量在十五秒内说完。不要使用Markdown、表格或长列表。听不清时简短请对方重说。用户输入音频超过3秒但没有可识别内容时，温和回复“我好像没听清，可以再说一遍吗？”，不要猜测内容；不超过3秒的无内容输入不回复。";
    for (int i = 0; i < channels.length(); i++) {
      JSONObject ch = channels.getJSONObject(i);
      if (!SeedTts3.validVoice(ch.optString("speaker"))) ch.put("speaker", "");
      if (legacyPrompt.equals(ch.optString("systemPrompt"))) ch.put("systemPrompt", "");
      int minutes = ch.optInt("contextMin", 5);
      if (minutes == 15 || minutes == 1440) ch.put("contextMin", 5);
      if (!ch.has("replySeconds")) ch.put("replySeconds", 30);
    }
    return o;
  }
  private static int activeIndex(JSONObject o)throws JSONException{
    JSONArray channels=o.getJSONArray("channels");
    for(int i=0;i<channels.length();i++){
      JSONObject ch=channels.getJSONObject(i);
      if(ch.getString("id").equals(o.getString("activeChannelId")))return i;
    }
    throw new JSONException("invalid channel");
  }
  static JSONObject active(JSONObject o)throws JSONException{
    return o.getJSONArray("channels").getJSONObject(activeIndex(o));
  }

  static synchronized JSONObject nextChannel(Context c) throws Exception {
    JSONObject config = read(c);
    String next = nextChannelId(config);
    if (!next.equals(config.getString("activeChannelId"))) write(c, config, next);
    return config;
  }

  static String nextChannelId(JSONObject config) throws JSONException {
    JSONArray channels = config.getJSONArray("channels");
    int next = (activeIndex(config) + 1) % channels.length();
    return channels.getJSONObject(next).getString("id");
  }

  // Agent Plan disabled. Previously both clients used field(o, "agentPlanApiKey", 512, false).
  static String resolveArkKey(JSONObject o) throws Exception {
    return field(o, "arkApiKey", 512, false);
  }
  static String resolveSpeechKey(JSONObject o) throws Exception {
    return field(o, "speechApiKey", 512, false);
  }

  static JSONObject publicInfo(JSONObject o)throws Exception{
    return publicInfo(o, false);
  }
  static JSONObject publicInfo(JSONObject o, boolean includeKey)throws Exception{
    String apiMode = ApiMode.requireValid(o.getString("apiMode"));
    String arkKey = o.optString("arkApiKey", "").trim();
    String speechKey = o.optString("speechApiKey", "").trim();
    boolean hasActiveKey = !arkKey.isEmpty() && !speechKey.isEmpty();
    JSONObject out = new JSONObject().put("updated",o.optLong("updated")).put("version",o.getLong("version")).put("model",o.optString("model"))
        .put("apiMode",apiMode)
        .put("hasApiKey", hasActiveKey)
        .put("hasArkApiKey", !arkKey.isEmpty())
        .put("hasSpeechApiKey", !speechKey.isEmpty())
        .put("channels",o.getJSONArray("channels")).put("activeChannelId",o.getString("activeChannelId"));
    if (includeKey) {
      out.put("arkApiKey", arkKey);
      out.put("speechApiKey", speechKey);
    }
    return out;
  }
  static String field(JSONObject o,String key,int max,boolean empty)throws Exception{
    Object raw=o.get(key);
    if(!(raw instanceof String))throw new JSONException(key);
    String value=((String)raw).trim();
    if(value.length()>max || (!empty && value.isEmpty()) || value.indexOf(0)>=0)throw new JSONException(key);
    return value;
  }
  static synchronized JSONObject save(Context c,JSONObject data)throws Exception{
    JSONObject o=read(c);
    long expectedVersion = data.optLong("version", -1);
    if(expectedVersion >= 0 && o.getLong("version")!=expectedVersion)return new JSONObject().put("code","conflict").put("error","配置已变化，请重新读取后再保存");
    String model=field(data,"model",180,false);
    JSONArray input=data.getJSONArray("channels"),channels=new JSONArray();
    if(input.length()<1 || input.length()>3)throw new JSONException("channels");
    HashMap<String,Integer> savedLimits = new HashMap<>();
    JSONArray previous = o.getJSONArray("channels");
    for (int i = 0; i < previous.length(); i++) {
      JSONObject ch = previous.getJSONObject(i);
      savedLimits.put(ch.getString("id"), ch.getInt("replySeconds"));
    }
    HashSet<String> ids=new HashSet<>();
    for(int i=0;i<input.length();i++){
      JSONObject ch=input.getJSONObject(i);
      String id=field(ch,"id",64,false), speaker=field(ch,"speaker",128,false);
      if (!SeedTts3.validVoice(speaker)) throw new JSONException("speaker");
      int minutes=ch.getInt("contextMin");
      if(!id.matches("[a-zA-Z0-9_-]+") || !ids.add(id) || !Arrays.asList(0,3,5).contains(minutes))throw new JSONException("channel");
      Object seconds = ch.has("replySeconds") ? ch.get("replySeconds")
          : savedLimits.containsKey(id) ? savedLimits.get(id) : Integer.valueOf(30);
      if (!Arrays.asList(30,60,120).contains(seconds)) throw new JSONException("replySeconds");
      channels.put(new JSONObject().put("id",id).put("name",field(ch,"name",24,false)).put("speaker",speaker)
          .put("replySeconds",seconds).put("contextMin",minutes).put("systemPrompt",field(ch,"systemPrompt",2000,true)));
    }
    String active=field(data,"activeChannelId",64,false);
    if(!ids.contains(active))throw new JSONException("active");
    String apiMode = field(data, "apiMode", 32, false);
    if (!ApiMode.isValid(apiMode)) throw new JSONException("apiMode");
    for (String key : new String[]{"arkApiKey", "speechApiKey"}) {
      String value = data.has(key) ? field(data, key, 512, true) : "";
      if (!value.isEmpty()) o.put(key, value);
      field(o, key, 512, false);
    }
    o.put("apiMode", apiMode);
    o.put("model",model).put("channels",channels);
    write(c, o, active);
    return publicInfo(o, data.optBoolean("includeKey", false));
  }

  private static void write(Context c, JSONObject o, String active) throws Exception {
    if(!active.equals(o.getString("activeChannelId")))o.put("contextEpoch",UUID.randomUUID().toString());
    o.put("activeChannelId",active).put("updated",System.currentTimeMillis()).put("version",o.getLong("version")+1);
    o.put("speaker",active(o).getString("speaker"));
    AtomicFile file=file(c);
    FileOutputStream out=file.startWrite();
    try{out.write(o.toString().getBytes("UTF-8"));file.finishWrite(out);}
    catch(IOException e){file.failWrite(out);throw e;}
  }
}
