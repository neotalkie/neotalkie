const path=require('node:path'),fs=require('node:fs');
const firmware=process.env.NEOTALKIE_FIRMWARE_ROOT || path.resolve(__dirname,'../..');
exports.firmwareFile=name=>path.resolve(firmware,name);
const bundled=path.resolve(firmware,'.tools/android/jdk/Contents/Home');
const home=process.env.NEOTALKIE_JAVA_HOME||process.env.JAVA_HOME||(fs.existsSync(bundled)?bundled:null);
exports.java=name=>home?path.join(home,'bin',name):name;
