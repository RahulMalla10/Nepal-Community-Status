import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import { File } from "expo-file-system";
import { useVideoPlayer, VideoView } from "expo-video";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors } from "@/constants/Colors";

const MAX_VIDEO_SECONDS = 60;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export type CapturedMedia = {
  uri: string;
  name: string;
  mimeType: string;
  kind: "photo" | "video";
  sizeBytes: number | null;
  durationMs: number | null;
  captured: true;
};

export default function CameraCaptureModal({
  visible,
  onClose,
  onCapture,
}: {
  visible: boolean;
  onClose: () => void;
  onCapture: (media: CapturedMedia) => void;
}) {
  const camera = useRef<CameraView>(null);
  const durationRef = useRef(0);
  const discardRecording = useRef(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [microphonePermission, requestMicrophonePermission] =
    useMicrophonePermissions();
  const [mode, setMode] = useState<"photo" | "video">("photo");
  const [capture, setCapture] = useState<CapturedMedia | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");

  function close() {
    if (recording) {
      discardRecording.current = true;
      camera.current?.stopRecording();
      setRecording(false);
    }
    setCapture(null);
    setError("");
    onClose();
  }

  async function takePhoto() {
    if (!camera.current) return;
    setError("");
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.9 });
      if (!picture) {
        setError("The camera did not return a photo. Please try again.");
        return;
      }
      const file = new File(picture.uri);
      setCapture({
        uri: picture.uri,
        name: `report-photo-${Date.now()}.jpg`,
        mimeType: "image/jpeg",
        kind: "photo",
        sizeBytes: file.size,
        durationMs: null,
        captured: true,
      });
    } catch (captureError) {
      setError(
        captureError instanceof Error
          ? captureError.message
          : "The photo could not be captured.",
      );
    }
  }

  async function startRecording() {
    if (!camera.current) return;
    setError("");
    let hasMicrophone = microphonePermission?.granted ?? false;
    if (!hasMicrophone) {
      const permission = await requestMicrophonePermission();
      hasMicrophone = permission.granted;
    }
    setMuted(!hasMicrophone);
    if (!hasMicrophone) {
      setError("Microphone access is off; this video will be recorded silently.");
    }

    discardRecording.current = false;
    durationRef.current = 0;
    setSeconds(0);
    setRecording(true);
    try {
      const result = await camera.current.recordAsync({
        maxDuration: MAX_VIDEO_SECONDS,
        maxFileSize: MAX_VIDEO_BYTES,
        progressUpdateInterval: 0.25,
      });
      if (!result || discardRecording.current) return;

      const file = new File(result.uri);
      setCapture({
        uri: result.uri,
        name: `report-video-${Date.now()}.mp4`,
        mimeType: "video/mp4",
        kind: "video",
        sizeBytes: file.size,
        durationMs: Math.min(
          MAX_VIDEO_SECONDS * 1000,
          Math.ceil(durationRef.current * 1000),
        ),
        captured: true,
      });
    } catch (recordingError) {
      if (!discardRecording.current) {
        setError(
          recordingError instanceof Error
            ? recordingError.message
            : "The video could not be recorded.",
        );
      }
    } finally {
      setRecording(false);
    }
  }

  function retake() {
    setCapture(null);
    setError("");
  }

  function useCapture() {
    if (!capture) return;
    if (
      capture.kind === "video" &&
      (capture.durationMs === null ||
        capture.durationMs > MAX_VIDEO_SECONDS * 1000)
    ) {
      setError("Videos must be 60 seconds or shorter. Please record again.");
      return;
    }
    onCapture(capture);
    setCapture(null);
    setError("");
    onClose();
  }

  const canUseCamera = cameraPermission?.granted === true;

  return (
    <Modal
      animationType="slide"
      onRequestClose={close}
      presentationStyle="fullScreen"
      visible={visible}
    >
      <View style={styles.screen}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close camera"
            onPress={close}
            style={styles.headerButton}
          >
            <Ionicons name="close" size={23} color={colors.ink} />
          </Pressable>
          <Text style={styles.headerTitle}>
            {capture ? "Preview capture" : "Capture report media"}
          </Text>
          <View style={styles.headerButton} />
        </View>

        {!cameraPermission ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>Checking camera permission…</Text>
          </View>
        ) : !canUseCamera ? (
          <View style={styles.centerState}>
            <Ionicons
              name="camera-outline"
              size={35}
              color={colors.brand}
            />
            <Text style={styles.stateTitle}>Camera access is needed</Text>
            <Text style={styles.stateText}>
              You can continue without camera capture and attach media from
              your library.
            </Text>
            {cameraPermission.canAskAgain ? (
              <ActionButton
                label="Allow camera"
                onPress={() => void requestCameraPermission()}
              />
            ) : (
              <ActionButton
                label="Open settings"
                onPress={() => void Linking.openSettings()}
              />
            )}
          </View>
        ) : capture ? (
          <CapturePreview capture={capture} />
        ) : (
          <View style={styles.preview}>
            <CameraView
              ref={camera}
              facing="back"
              mode={mode === "photo" ? "picture" : "video"}
              mute={muted}
              onMountError={(event) => setError(event.message)}
              onRecordingProgress={(event) => {
                const duration = Math.min(
                  MAX_VIDEO_SECONDS,
                  event.duration,
                );
                durationRef.current = duration;
                setSeconds(Math.ceil(duration));
              }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.cameraOverlay}>
              <View style={styles.modePicker}>
                {(["photo", "video"] as const).map((nextMode) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: mode === nextMode }}
                    key={nextMode}
                    onPress={() => {
                      if (!recording) setMode(nextMode);
                    }}
                    style={[
                      styles.modeOption,
                      mode === nextMode && styles.modeOptionSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeText,
                        mode === nextMode && styles.modeTextSelected,
                      ]}
                    >
                      {nextMode === "photo" ? "Photo" : "Video"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.timer}>
                {recording
                  ? `Recording · ${seconds}/${MAX_VIDEO_SECONDS}s`
                  : mode === "video"
                    ? "Maximum video length: 60 seconds"
                    : "Take a clear photo of the issue"}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  recording
                    ? "Stop video recording"
                    : mode === "photo"
                      ? "Take photo"
                      : "Start video recording"
                }
                onPress={() => {
                  if (recording) camera.current?.stopRecording();
                  else if (mode === "photo") void takePhoto();
                  else void startRecording();
                }}
                style={[
                  styles.shutter,
                  mode === "video" && styles.videoShutter,
                  recording && styles.recordingShutter,
                ]}
              >
                <View
                  style={[
                    styles.shutterInner,
                    mode === "video" && styles.videoShutterInner,
                    recording && styles.recordingShutterInner,
                  ]}
                />
              </Pressable>
            </View>
          </View>
        )}

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        {capture ? (
          <View style={styles.previewActions}>
            <ActionButton label="Retake" onPress={retake} secondary />
            <ActionButton label="Use media" onPress={useCapture} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function CapturePreview({ capture }: { capture: CapturedMedia }) {
  if (capture.kind === "photo") {
    return <Image source={{ uri: capture.uri }} style={styles.capturePreview} />;
  }

  return <VideoCapturePreview uri={capture.uri} />;
}

function VideoCapturePreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (videoPlayer) => {
    videoPlayer.loop = true;
    videoPlayer.play();
  });

  return (
    <VideoView
      contentFit="contain"
      nativeControls
      player={player}
      style={styles.capturePreview}
    />
  );
}

function ActionButton({
  label,
  onPress,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        secondary && styles.secondaryButton,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.actionText, secondary && styles.secondaryText]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingTop: 44,
    paddingHorizontal: 18,
    paddingBottom: 24,
    gap: 14,
    backgroundColor: colors.background,
  },
  header: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
  },
  preview: {
    flex: 1,
    overflow: "hidden",
    borderRadius: 22,
    backgroundColor: "#111111",
  },
  cameraOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 18,
    paddingBottom: 28,
  },
  modePicker: {
    flexDirection: "row",
    padding: 4,
    gap: 2,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  modeOption: {
    minWidth: 70,
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  modeOptionSelected: {
    backgroundColor: colors.surface,
  },
  modeText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: "700",
  },
  modeTextSelected: {
    color: colors.ink,
  },
  timer: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.55)",
    color: colors.surface,
    fontSize: 12,
    fontWeight: "700",
  },
  shutter: {
    width: 72,
    height: 72,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: colors.surface,
    borderRadius: 40,
  },
  videoShutter: {
    borderColor: "#F5C5C2",
  },
  recordingShutter: {
    borderColor: colors.danger,
  },
  shutterInner: {
    width: 54,
    height: 54,
    borderRadius: 30,
    backgroundColor: colors.surface,
  },
  videoShutterInner: {
    width: 25,
    height: 25,
    borderRadius: 14,
    backgroundColor: colors.danger,
  },
  recordingShutterInner: {
    width: 25,
    height: 25,
    borderRadius: 6,
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 20,
  },
  stateTitle: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
  },
  stateText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  error: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
  },
  capturePreview: {
    flex: 1,
    width: "100%",
    borderRadius: 18,
    backgroundColor: "#111111",
  },
  previewActions: {
    flexDirection: "row",
    gap: 10,
  },
  actionButton: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.brand,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  actionText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: "800",
  },
  secondaryText: {
    color: colors.brandDark,
  },
  pressed: {
    opacity: 0.78,
  },
});
