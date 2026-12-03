# Orca 双向音频

这是随 Orca 移动应用（iOS 和 Android）一同维护的 Expo 模块，用于采集 PCM 麦克风音频。Orca 将它用于语音听写。上游的播放路径没有调用方，已移除。

支持以下功能。

- 请求录音权限。
- 采集经过声学回声消除的 PCM 麦克风样本，格式为单声道、16 位、16 kHz。
- 提供输入音量，取值为 0 到 1 之间的浮点数。
- 仅 iOS：获取麦克风模式，并提示用户选择模式。

<a id="installation"></a>

## 安装

```
npm i @orca/expo-two-way-audio
```

<a id="usage"></a>

## 用法

1. 请求录音权限。

   ```JSX
   import {useMicrophonePermissions} from "@orca/expo-two-way-audio";

   const [micPermission, requestMicPermission] = useMicrophonePermissions();
   console.log(micPermission);
   ```

1. 调用任何音频功能之前，先初始化模块。

   ```JSX
   useEffect(() => {
       const initializeAudio = async () => {
           await initialize();
       };
       initializeAudio();
   }, []);

   ```

1. 获取麦克风样本。

   ```JSX
   // Set up a function to deal with microphone sample events.
   // In this case just print the data in the console.
   useExpoTwoWayAudioEventListener(
       "onMicrophoneData",
       useCallback<MicrophoneDataCallback>((event) => {
           console.log(`MIC DATA: ${event.data}`);
       }, []),
   );

   // Unmute the microphone to get microphone data events
   toggleRecording(true);
   ```

<a id="notes"></a>

## 注意事项

expo-two-way-audio 的部分音频功能无法在模拟器中使用，包括声学回声消除、降噪和 iOS 麦克风模式。请在实体设备上运行 Orca 移动应用来测试这些功能。

```bash
# iOS
npx expo run:ios --device --configuration Release

# Android
npx expo run:android --device --variant release
```

Android 需要 `RECORD_AUDIO` 和 `MODIFY_AUDIO_SETTINGS` 权限。Expo 应用可在 `app.json` 中添加：

```javascript
expo.android.permissions: ["RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS"]
```
