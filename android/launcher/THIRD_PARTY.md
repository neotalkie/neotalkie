# Third-party runtime components

`com.neotalkie.launcher` uses Android framework and standard JDK libraries only, with no bundled third-party runtime JARs (OTA HTTP requests use `HttpURLConnection`, and `build.py` bundles OkHttp/Okio into `talk` only).
