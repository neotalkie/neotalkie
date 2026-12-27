#!/usr/bin/env python3
"""Run host-only protocol tests. Deliberately has no ADB or network operations."""
from pathlib import Path
import os
from build import APP, JAVA, OUT, ROOT, run, LIBS, TOOLS

dest = OUT / 'test-classes'
dest.mkdir(parents=True, exist_ok=True)
names = ['RotaryVolume', 'LogicalAction', 'DeviceProfile', 'DeviceKeyMapper', 'VolumeStripLayout', 'ApiMode', 'SeedTts3', 'ReplyTextStream', 'PttHandoff', 'PttLease', 'UiContract', 'Protocol', 'Sse', 'ConversationMemory', 'ServiceCheckResult', 'RecordingFeedback', 'TurnText', 'TurnPhase', 'PlaybackVolume']
sources = []
for name in names:
    candidates = list((ROOT / 'android/common/src').rglob(name + '.java')) + list((APP / 'src').rglob(name + '.java'))
    assert len(candidates) == 1, name
    sources += candidates
sources += list((ROOT / 'android/common/tests').rglob('*.java'))
sources += list((APP / 'tests').rglob('*.java'))
sources += [ROOT / ('android/launcher/src/com/neotalkie/device/'+name+'.java') for name in ['BleGuard','BluetoothArbiter','BluetoothTransaction','BleSetupWindow','BleProbeProtocol','WifiProvisionSession','LanHandshake','OtaManifest','X25519','BleSyncSession']]
sources += list((ROOT / 'android/launcher/tests').rglob('*.java'))
for name in ['PttSequence', 'SpeakerName', 'SpeakerGain']:
    sources.append(ROOT / 'android/audio-link/src/com/neotalkie/audiolink' / (name + '.java'))
sources += list((ROOT / 'android/audio-link/tests').rglob('*.java'))
for name in ['LanAuth', 'WebSocketCodec', 'LanUplinkBuffer']:
    sources.append(ROOT / 'android/lan-link/src/com/neotalkie/lanlink' / (name + '.java'))
sources += list((ROOT / 'android/lan-link/tests').rglob('*.java'))
classpath = os.pathsep.join(map(str, [dest, *LIBS, TOOLS / 'libs/json-20240303.jar']))
run(JAVA / 'bin/javac', '-encoding', 'UTF-8', '-cp', classpath, '-d', dest, *sources)
run(JAVA / 'bin/java', '-cp', classpath, 'com.neotalkie.device.SeedTts3Test')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.RotaryVolumeTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.DeviceKeyMapperTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.VolumeStripLayoutTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.ApiModeTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.ReplyTextStreamTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.ProtocolTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.ConversationMemoryTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.ServiceCheckResultTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.RecordingFeedbackTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.TurnTextTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.TurnPhaseTest')

run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.PlaybackVolumeTest')

run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.PttHandoffTest')

run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.PttLeaseTest')

run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.BleProbeProtocolTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.BleSyncSessionTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.BleSetupWindowTest')

run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.LanHandshakeTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.OtaManifestTest')

run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.audiolink.PttSequenceTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.BleGuardTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.BluetoothModelTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.device.BluetoothTransactionTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.audiolink.SpeakerIdentityTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.audiolink.SpeakerGainTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.lanlink.LanAuthTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.lanlink.WebSocketCodecTest')
run(JAVA / 'bin/java', '-cp', dest, 'com.neotalkie.lanlink.LanUplinkBufferTest')
