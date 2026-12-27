from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics as pm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from PIL import Image
import glob,re,os
here=os.path.dirname(os.path.abspath(__file__))
repo=os.path.abspath(os.path.join(here,'../..'))
for k,f in zip(['R','B'],['Light','Medium']):pm.registerFont(TTFont(k,'/System/Library/Fonts/STHeiti '+f+'.ttc',subfontIndex=1))
links=re.findall(r'\]\((https://console.volcengine.com/[^)]+)\)',open(os.path.join(here,'README.md')).read())[:5]
links+=['https://console.volcengine.com/user/authentication/','https://docs.volcengine.com/docs/doubao-voice/console-guidance?lang=zh','https://docs.volcengine.com/docs/ark/manage-api-keys?lang=zh','https://docs.volcengine.com/docs/ark/web-search?lang=zh','https://github.com/neotalkie/neotalkie/tree/main/docs/volcengine-setup']
src=os.path.join(here,'assets')+'/'
pdf_out=os.path.join(here,'NeoTalkie-火山引擎开通指南.pdf')
c=Canvas(pdf_out,pagesize=(596,842));c.setTitle('NeoTalkie｜喂喂有回音 · 火山引擎开通指南');c.setAuthor('NeoTalkie')
ink='#12263B';blue='#1153B5';teal='#00796B';grey='#476079';line='#D9E4EE';light='#EDF5FE';orange='#A74A15'
def t(x,y,s,z=12,col=ink,f='R'):
 w=pm.stringWidth(s,f,z)
 if x+w>559:print('overflow',p,x,y,s,x+w)
 c.setFillColor(HexColor(col));c.setFont(f,z);c.drawString(x,842-y,s)
def block(x,y,w,h,bg=light,r=7):
 c.setFillColor(HexColor(bg));c.roundRect(x,842-y-h,w,h,r,fill=1,stroke=0)
def link(x,y,s,n,z=11):
 t(x,y,s,z,blue,'B');w=pm.stringWidth(s,'B',z);block(x,y+3,w,.65,blue,0);c.linkURL(links[n],(x,842-y-5,x+w,842-y+z),relative=0)
def page(i,title,sub):
 global p
 p=i
 if i>1:c.showPage()
 c.bookmarkPage(str(i));c.addOutlineEntry(title,str(i))
 for j,h in enumerate([7,13,19,12,6]):block(40+j*4,35-h/2,2.5,h,teal,1)
 t(68,40,'NeoTalkie',14,ink,'B');t(152,40,'喂喂有回音   /   手台配置指南',10,grey);t(476,40,'2026.12   /   CN',10,grey)
 block(40,56,516,1,line,0);t(40,99,title,26,ink,'B');t(41,128,sub,12,grey)
 block(40,794,516,1,line,0);t(40,815,'火山引擎开通指南     /     按量付费',9,grey);t(504,816,'%02d   /   08'%i,10,blue,'B')
def h(y,s):t(40,y,s,16,blue,'B')
def para(y,*ss):
 for j,s in enumerate(ss):t(40,y+j*21,s)
def note(y,title,*ss):
 block(40,y,516,47+19*len(ss),'#FFF3E6');t(54,y+22,title,12,orange,'B')
 for j,s in enumerate(ss):t(54,y+43+j*19,s,11,ink)
def pic(n,x,y,w,crop=None):
 a=glob.glob(src+('%02d-'%n)+'*')[0] if type(n)==int else n
 W,H=Image.open(a).size;u,v,b,d=crop or (0,0,W,H);s=w/b;hh=d*s
 c.saveState();path=c.beginPath();path.rect(x,842-y-hh,w,hh);c.clipPath(path,stroke=0)
 c.drawImage(a,x-u*s,842-y-(H-v)*s,W*s,H*s,mask='auto');c.restoreState()
 c.setStrokeColor(HexColor(line));c.setLineWidth(.65);c.rect(x,842-y-hh,w,hh,stroke=1)
 return hh
def strip(n,y,a,b):
 pic(n,40,y,367,a);pic(n,418,y,138,b)
def nav(y,s,i):link(40,y,s,i)
page(1,'火山引擎开通指南','让手台听懂你的话、联网查资料，再把回答读出来。')
h(173,'先准备四项服务，最后只填两把密钥')
for i,(a,b,d) in enumerate([('豆包语音','流式语音识别2.0  +  语音合成3.0','共用语音密钥'),('火山方舟','方舟模型（全选） +  联网内容插件','共用方舟密钥')]):
 y=193+58*i;block(40,y,516,51,light if not i else '#E5F5F1');t(53,y+31,a,13,blue if not i else teal,'B');t(143,y+31,b,11.5);t(462,y+31,d,11,grey)
h(345,'从这里开始')
t(40,371,'在电脑上点击蓝色链接打开控制台，手机留给扫脸和微信小程序。',12)
for i,(a,b,k,j) in enumerate([('登录并完成个人实名认证','认证中心',5,2),('开通识别与合成','豆包语音 · 开通管理',0,3),('领取语音密钥','豆包语音 · API Key 管理',1,4),('全选开通方舟模型','火山方舟 · 模型',2,5),('开通联网搜索','火山方舟 · 应用组件',4,6),('领取方舟密钥','火山方舟 · API Key 管理',3,7),('连接手台并试问','查看小程序填写示例',None,8)]):
 y=407+i*36;t(40,y,'%02d'%(i+1),11,teal,'B');t(73,y,a,12);t(514,y,'第%d页'%j,10,grey)
 if k!=None:link(283,y,b,k)
 else:t(283,y,b,11,blue,'B');c.linkRect('',str(j),(282,842-y-4,465,842-y+13),thickness=0)
 block(40,y+12,516,.6,line,0)
note(650,'按量付费，开通后不用就不产生调用费','语音、模型和搜索按各自的实际用量计费。适用的免费额度用完后，继续使用会产生费用。','手台只支持按量付费（payg），请勿使用 Agent Plan 套餐密钥。')
link(40,773,'NeoTalkie 项目说明与开通附录',9)
page(2,'01   登录与实名认证','已通过实名认证的账号可直接翻到第 3 页。首次注册请准备好手机和本人证件。')
nav(164,'打开火山引擎认证中心',5)
pic(1,40,190,243,(12,36,416,272));pic(3,299,190,257,(30,24,480,297))
h(390,'用手机号登录')
para(418,'选择「手机号登录」，输入手机号并获取验证码。填入短信验证码，点击「登录 / 注册」。','首次登录会弹出注册提示。阅读服务条款与隐私政策，同意后点「同意并继续」。')
h(485,'按账号归属选择认证方式')
para(512,'看到「暂无访问权限」时，点「前往实名认证」。个人账号可选下图第一项「立即认证」。')
pic(4,40,533,516,(6,186,790,185))
para(684,'在官网填写本人姓名和身份证号码，阅读并同意认证协议后，点「使用微信/抖音 APP 扫脸」。','选择微信，用手机扫一扫，按提示完成本人验证。电脑显示「个人实名认证成功」后继续。')
t(40,762,'请在官网完成验证。不要转发短信验证码、证件照片或认证二维码。',11,orange,'B')
page(3,'02   让手台听得懂，也能说话','识别负责把声音变成文字，合成负责把回答读出来。两项都要开通。')
nav(162,'打开豆包语音 · 开通管理',0)
para(196,'使用默认项目 default。首次看到免费额度说明，点「我知道了」，回到模型列表。','分别找到下面两行，点击各自行末的「开通」。图中省略了列表中间的空白区域。')
for i,(n,a) in enumerate([(7,'A   语音识别  /  流式语音识别2.0'),(6,'B   语音合成  /  语音合成3.0')]):
 y=260+i*92;t(40,y,a,13,teal,'B');strip(n,y+11,(0,0,546,79),(1330,0,180,79))
pic(8,40,436,251);pic(9,305,436,251)
para(703,'核对弹窗顶部的名称、单价和协议，确认接受后分别点「开通模型」。','回到列表，两行都应显示「已开通」。注意区分「流式语音识别」和「录音文件识别」。')
t(40,771,'本次页面示例显示识别 1 元/小时，合成 1.5 元/万字。实际费用以开通时的页面为准。',10.8,orange,'B')
page(4,'03   创建一把语音密钥','识别和合成共用这把密钥。第一次操作时，先确认页面左上角的项目。')
nav(164,'打开豆包语音 · API Key 管理',1)
pic(16,40,192,516,(0,91,680,110))
h(333,'核对项目，再给密钥起名')
para(363,'如果已有可用的同项目密钥，可直接使用。新建时点「创建API Key」，在名称栏输入','NeoTalkie-Speech，点「确定」。如果项目不对，先取消，切换到开通语音的项目。')
pic(17,85,411,426)
h(663,'复制密钥值')
para(693,'按页面提示复制 API Key，保存在自己的密码管理器中。小程序里对应「语音服务 API Key」。','NeoTalkie-Speech 只是方便辨认的名称，不能填进密钥框。')
link(40,766,'官方说明 · 豆包语音控制台',6)
page(5,'04   全选开通方舟模型','一次开通当前可选的模型，之后在小程序里选择用哪一款回答问题。')
nav(162,'打开火山方舟 · 开通管理 · 模型',2)
para(197,'在「模型」页点「一键开通所有模型」。也可以从下图任一行的「开通服务」进入。','小程序默认使用 DeepSeek V4.1 Flash。全选后，无需逐个查找或开通模型。')
pic(11,40,236,329,(5,31,474,159));pic(11,380,236,90,(1464,31,130,159))
h(382,'勾选「全选」，去掉视频模型')
pic(21,40,399,362)
for i,s in enumerate(['勾选左下角「全选」，再取消','勾选带「预留金」标记的项','（手台无需视频模型）。','','「自动开通新增模型」','可以保持关闭。','','阅读并同意条款后，点击','「确定开通与授权」。','','返回列表，确认要用的','模型显示「已开通」。']):t(416,418+i*21,s,11,grey)
note(683,'按量付费，不用不收费','手台只需要语言问答模型（如 DeepSeek V4.1 Flash），不需要视频生成模型。','取消勾选带「预留金」标记的模型后直接开通即可，开通后不调用不产生费用。')
page(6,'05   开通联网内容插件','手台默认启用联网搜索。搜索沿用方舟密钥，无需再申请第三把。')
nav(162,'打开火山方舟 · 应用组件库 · 应用组件',4)
para(197,'选择「应用组件」，找到「联网内容插件」，点击同一行右侧的「开通」。','已开通就直接跳到下一页。无需另购「豆包搜索 Custom 版」。')
pic(14,40,241,284,(6,40,411,106));pic(14,40,329,263,(15,303,390,61));pic(14,311,329,245,(1226,303,365,61))
h(408,'在购买页确认后付费规则')
para(436,'页面会列出不同的内容来源。下图是本次操作时的价格示例，请按自己的页面核对。')
pic(15,40,454,124,(398,18,164,248));pic(15,171,454,385,(952,18,509,248))
para(666,'一次提问可能触发多个内容源。接受费用和协议后勾选条款，点「立即购买」，按提示完成。','回到应用组件列表，确认插件状态变为「已开通」。')
pic(15,40,700,247,(0,432,345,105));pic(15,369,700,187,(1240,432,249,105))
link(440,163,'官方说明 · 联网搜索',8,10)
page(7,'06   创建方舟密钥','用同一把方舟密钥完成问答和联网搜索。请确认当前项目与所选模型匹配。')
nav(163,'打开火山方舟 · API Key 管理',3)
pic(18,72,185,452,(0,165,680,95))
h(301,'选择项目、名称和权限')
para(330,'点「创建 API Key」，确认所属项目。名称可填 NeoTalkie-Ark，方便日后识别。','下图是页面默认权限。若选择「自定义」，请确保能访问小程序选用的模型。')
pic(19,70,377,456)
para(688,'确认权限范围后点「创建」，按页面提示复制并妥善保存密钥值。已有可用密钥可直接复用。','小程序里对应「问答模型的 API Key」。若密钥泄露，请及时禁用，换新后再写入手台。')
link(40,764,'官方说明 · 方舟 API Key 管理和权限设置',7)
page(8,'07   写入手台，试问一句','准备好微信小程序「喂喂有回音」。打开手机蓝牙，让手台保持亮屏。')
h(171,'先连接手台')
for i,n in enumerate(['home-ble','ble-ready']):pic(os.path.join(here,'assets/'+n+'.png'),40+i*154,193,140)
for i,s in enumerate(['手台选择「配置本机」→「手机配置」。','在小程序顶部点「连接」，核对屏幕上的','NeoTalkie-XXXX，选择对应设备。','如需配网，展开「配置 2.4GHz Wi-Fi」，','填入网络名称和密码。']):t(353,207+22*i,s,10.6,grey)
h(353,'在「火山大模型 · 按量付费」中填写')
for i,(a,b) in enumerate([('语言模型','DeepSeek V4.1 Flash 或你已开通的同款模型'),('问答模型的 API Key','粘贴方舟密钥值（第 7 页）'),('语音服务 API Key','粘贴豆包语音密钥值（第 4 页）')]):
 y=375+i*41;block(40,y,516,38,light if i!=2 else '#E5F5F1',4);t(54,y+24,a,12,ink,'B');t(237,y+24,b,11.5)
para(529,'点「写入到设备」。写入成功后等手台连上 Wi-Fi，再打开「喂喂有回音」。')
h(575,'按住 PTT 讲话，松开听回答')
para(607,'先问「一加一等于几？」。听到回答后，再问「请联网查一下今天北京的天气」。','第二次可结合方舟用量记录核对搜索是否触发。试问会消耗额度，也可能产生费用。')
note(661,'如果没有听到预期的回答','识别不到声音或没有播报，检查两项语音服务和所属项目。问答失败，检查网络和模型权限。','只有联网问题失败，检查「联网内容插件」。反馈问题时请遮住两把密钥和个人信息。')
t(40,772,'手台画面来自 NeoTalkie 设计资源，设备编号仅作示例。',10,grey)
c.save()
print(links)
