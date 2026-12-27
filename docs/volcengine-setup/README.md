# 如何开通火山引擎服务

> 图文操作手册：[NeoTalkie 火山引擎开通指南（PDF）](NeoTalkie-火山引擎开通指南.pdf)

使用「喂喂有回音」前，请登录火山引擎，按下面三步开通服务，最后把 **两把 API Key** 写入手台。手台只支持按量付费（`payg`），请先查看各项价格。免费额度用完后可能自动计费。请勿使用 Agent Plan 套餐密钥。

> **开通前，先看这两个容易选错的地方**
>
> - **语音要开两项，共用一把密钥。** 只开「语音合成3.0」，手台能读出回答，却听不懂你说的话，还要开「流式语音识别2.0」。
> - **联网搜索选「联网内容插件」。** 手台用方舟密钥调用它，不用再开「豆包搜索 Custom 版」，也不用申请第三把密钥。

## 1. 让手台听懂你说的话、读出回答

打开 [豆包语音 → 开通管理](https://console.volcengine.com/speech/new/setting/activate?projectName=default)，分别找到下面两项，点击「开通」并确认状态为「已开通」。

- **语音识别 → 流式语音识别2.0**，把按住 PTT 时说的话转成文字。不要选「录音文件识别」。
- **语音合成 → 语音合成3.0**（Doubao-Seed-TTS-3.0），把回答读出来。

进入 [豆包语音 → API Key管理](https://console.volcengine.com/speech/new/setting/apikeys?projectName=default)，创建或选用一把语音密钥，识别和合成共用。上面两个链接默认打开 `default` 项目。如果切换了项目，请在同一项目下开通服务和创建密钥。

## 2. 选择回答问题的大模型

打开 [火山方舟 → 开通管理 → 模型](https://console.volcengine.com/ark/region:cn-beijing/openManagement)，搜索小程序里选用的模型，例如默认的 **DeepSeek V4.1 Flash**。核对版本后开通对应模型即可（如果使用「一键开通所有模型」，可取消勾选带「预留金」标记的视频模型，手台仅需语言模型）。若找不到该版本，可在小程序和控制台中选择双方都提供、支持联网搜索的同一款模型。

进入 [火山方舟 → API Key 管理](https://console.volcengine.com/ark/region:cn-beijing/apiKey)，创建或选用一把方舟密钥。如果限制了密钥权限，请确认它能调用刚开通的模型。

## 3. 让模型能联网查资料

打开 [火山方舟 → 开通管理 → 应用组件库 → 应用组件](https://console.volcengine.com/ark/region:cn-beijing/openManagement?LLM=%7B%7D&action=%7B%7D&advancedActiveKey=component&tab=Application)，找到 **联网内容插件**，点击「开通服务」。如果已显示「已开通」，跳过这一步。

手台默认启用联网搜索，使用方舟密钥调用插件，搜索可能单独计费。无需另领搜索密钥，也无需开通旁边的「豆包搜索 Custom 版」。两者的区别见[方舟联网搜索说明](https://docs.volcengine.com/docs/ark/web-search?lang=zh)。

## 把两把密钥写入手台

在手台打开「配置本机 → 手机配置」，用微信小程序连接手台，按下表填写。

| 小程序输入框 | 填入的密钥 |
| --- | --- |
| 问答模型的 API Key | 第 2 步的火山方舟密钥 |
| 语音服务 API Key | 第 1 步的豆包语音密钥 |

核对模型和 Wi-Fi 后，点击「写入到设备」。等手台连上网络，打开「喂喂有回音」，按住 PTT 问「今天北京天气怎么样？请联网查一下」，松手听回答。请勿把密钥发到群聊、截图或公开的问题反馈中。

---

## 重新生成 PDF

本目录下的 [`make.py`](make.py) 和 [`assets/`](assets/) 为图文版 PDF 的源码与截图素材（依赖 `reportlab` 与 `Pillow`）：

```bash
python3 make.py
```
