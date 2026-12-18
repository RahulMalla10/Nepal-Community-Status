import { Ionicons } from "@expo/vector-icons";
import { File, UploadType } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { Link } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import CameraCaptureModal, {
  type CapturedMedia,
} from "@/components/CameraCaptureModal";
import ReportLocationPicker from "@/components/ReportLocationPicker";
import { colors } from "@/constants/Colors";
import { districts, municipalitiesForDistrict, wardsForMunicipality } from "@/data/nepalAdministrativeAreas";
import {
  ApiError,
  createIncident,
  formatCategory,
  getApiUrl,
  type IncidentPayload,
} from "@/lib/api";
import {
  clearAnonymousReporterToken,
  getAnonymousReporterToken,
} from "@/lib/reporterIdentity";
import { useAuth } from "@/providers/AuthProvider";

const categories = [
  "electricity",
  "water",
  "road",
  "landslide",
  "internet",
  "construction",
  "other",
] as const;
const categoryIcons: Record<(typeof categories)[number], keyof typeof Ionicons.glyphMap> = {
  electricity: "flash-outline",
  water: "water-outline",
  road: "car-outline",
  landslide: "warning-outline",
  internet: "wifi-outline",
  construction: "construct-outline",
  other: "help-circle-outline",
};
const photoTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);
const videoTypes = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
]);
const MAX_PHOTOS = 10;
const MAX_VIDEOS = 5;
const MAX_TOTAL_MEDIA = 10;
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_CAPTURED_VIDEO_MS = 60 * 1000;

type UploadStatus = "pending" | "uploading" | "uploaded" | "failed";
type ReportMedia = {
  id: string;
  uri: string;
  name: string;
  mimeType: string;
  kind: "photo" | "video";
  sizeBytes: number | null;
  durationMs: number | null;
  captured: boolean;
  progress: number;
  status: UploadStatus;
  error?: string;
};

function mediaTypeFor(asset: ImagePicker.ImagePickerAsset) {
  const type = asset.mimeType?.toLowerCase();
  if (type && (photoTypes.has(type) || videoTypes.has(type))) return type;
  const extension = asset.uri.split("?")[0].split(".").pop()?.toLowerCase();
  const typesByExtension: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    heic: "image/heic",
    heif: "image/heif",
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    m4v: "video/x-m4v",
  };
  return extension ? typesByExtension[extension] : undefined;
}

function apiErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "The request could not be completed. Please try again.";
}

function uploadErrorMessage(body: string, status: number) {
  try {
    const response = JSON.parse(body) as {
      detail?: string | { message?: string };
    };
    if (typeof response.detail === "string") return response.detail;
    if (response.detail?.message) return response.detail.message;
  } catch {
    return `Upload failed (${status}). Please try again.`;
  }
  return `Upload failed (${status}). Please try again.`;
}

export default function ReportScreen() {
  const { accessToken, ready, user } = useAuth();
  const [district, setDistrict] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [ward, setWard] = useState("");
  const [locality, setLocality] = useState("");
  const [category, setCategory] =
    useState<(typeof categories)[number]>("road");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [media, setMedia] = useState<ReportMedia[]>([]);
  const [reportId, setReportId] = useState<string | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [reporterToken, setReporterToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [busy, setBusy] = useState(false);
  const [canFinishWithoutMedia, setCanFinishWithoutMedia] = useState(false);
  const [cameraVisible, setCameraVisible] = useState(false);
  const [uploadController, setUploadController] =
    useState<AbortController | null>(null);

  const municipalities = district ? municipalitiesForDistrict(district) : [];
  const wards = district && municipality
    ? wardsForMunicipality(district, municipality)
    : [];
  const uploadedCount = media.filter((item) => item.status === "uploaded").length;
  const failedCount = media.filter((item) => item.status === "failed").length;

  function validateReport(): IncidentPayload | null {
    if (title.trim().length < 5 || title.trim().length > 200) {
      setError("Title must be between 5 and 200 characters.");
      return null;
    }
    if (description.trim().length < 20 || description.trim().length > 5000) {
      setError("Description must be between 20 and 5,000 characters.");
      return null;
    }
    if (!districts.includes(district)) {
      setError("Choose a district from the suggestions.");
      return null;
    }
    if (!municipalities.includes(municipality)) {
      setError("Choose a municipality from the suggestions.");
      return null;
    }
    const wardNumber = Number(ward);
    if (!Number.isInteger(wardNumber) || !wards.includes(wardNumber)) {
      setError("Choose a valid ward for the selected municipality.");
      return null;
    }
    if (locality.trim().length < 2 || locality.trim().length > 200) {
      setError("Locality must be between 2 and 200 characters.");
      return null;
    }

    return {
      title: title.trim(),
      description: description.trim(),
      category,
      district,
      municipality,
      ward: wardNumber,
      locality: locality.trim(),
      latitude,
      longitude,
    };
  }

  async function addAssets(assets: ImagePicker.ImagePickerAsset[]) {
    const accepted: ReportMedia[] = [];
    const validationErrors: string[] = [];
    let photoCount = media.filter((item) => item.kind === "photo").length;
    let videoCount = media.filter((item) => item.kind === "video").length;

    if (media.length + assets.length > MAX_TOTAL_MEDIA) {
      setMediaError("Attach no more than 10 files in total.");
      return;
    }

    for (const [index, asset] of assets.entries()) {
      const mimeType = mediaTypeFor(asset);
      const kind =
        asset.type === "video" || (mimeType?.startsWith("video/") ?? false)
          ? "video"
          : "photo";
      if (!mimeType || (kind === "photo" ? !photoTypes.has(mimeType) : !videoTypes.has(mimeType))) {
        validationErrors.push(`${asset.fileName ?? "File"} has an unsupported type.`);
        continue;
      }

      const sizeBytes = asset.fileSize ?? new File(asset.uri).size;
      const maximumSize = kind === "photo" ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
      if (sizeBytes === null || sizeBytes === undefined) {
        validationErrors.push(`Could not read the size of ${asset.fileName ?? "a file"}.`);
        continue;
      }
      if (sizeBytes > maximumSize) {
        validationErrors.push(
          `${asset.fileName ?? "File"} exceeds the ${kind === "photo" ? "15 MB photo" : "100 MB video"} limit.`,
        );
        continue;
      }
      if (kind === "photo" && photoCount >= MAX_PHOTOS) {
        validationErrors.push("Attach no more than 10 photos.");
        continue;
      }
      if (kind === "video" && videoCount >= MAX_VIDEOS) {
        validationErrors.push("Attach no more than 5 videos.");
        continue;
      }

      if (kind === "photo") photoCount += 1;
      else videoCount += 1;
      accepted.push({
        id: `${Date.now()}-${index}-${asset.uri}`,
        uri: asset.uri,
        name: asset.fileName ?? `report-${kind}-${index + 1}`,
        mimeType,
        kind,
        sizeBytes,
        durationMs: kind === "video" ? asset.duration ?? null : null,
        captured: false,
        progress: 0,
        status: "pending",
      });
    }

    setMedia((current) => [...current, ...accepted]);
    setMediaError(validationErrors.join(" "));
  }

  async function chooseMedia() {
    if (reportId || busy) return;
    setMediaError("");
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setMediaError(
          "Media library access is off. Allow access in Settings or use the camera.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images", "videos"],
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, MAX_TOTAL_MEDIA - media.length),
        quality: 0.9,
      });
      if (!result.canceled) await addAssets(result.assets);
    } catch (pickerError) {
      setMediaError(apiErrorMessage(pickerError));
    }
  }

  async function addCapturedMedia(capture: CapturedMedia) {
    setMediaError("");
    if (media.length >= MAX_TOTAL_MEDIA) {
      setMediaError("Attach no more than 10 files in total.");
      return;
    }
    if (
      capture.kind === "video" &&
      (capture.durationMs === null ||
        capture.durationMs > MAX_CAPTURED_VIDEO_MS)
    ) {
      setMediaError("Recorded videos must be 60 seconds or shorter.");
      return;
    }
    const maximumSize = capture.kind === "photo" ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
    if (capture.sizeBytes === null || capture.sizeBytes > maximumSize) {
      setMediaError(
        capture.kind === "photo"
          ? "Photos must be 15 MB or smaller."
          : "Videos must be 100 MB or smaller.",
      );
      return;
    }
    const count = media.filter((item) => item.kind === capture.kind).length;
    if (capture.kind === "photo" && count >= MAX_PHOTOS) {
      setMediaError("Attach no more than 10 photos.");
      return;
    }
    if (capture.kind === "video" && count >= MAX_VIDEOS) {
      setMediaError("Attach no more than 5 videos.");
      return;
    }

    setMedia((current) => [
      ...current,
      {
        ...capture,
        id: `${Date.now()}-${capture.uri}`,
        progress: 0,
        status: "pending",
      },
    ]);
  }

  function removeMedia(mediaId: string) {
    setMedia((current) => current.filter((item) => item.id !== mediaId));
  }

  async function uploadPendingMedia(
    incidentId: string,
    currentReporterToken: string | null,
  ) {
    let allUploaded = true;
    let terminalFailure = false;
    const itemsToUpload = media.filter(
      (item) => item.status !== "uploaded",
    );

    for (const item of itemsToUpload) {
      if (
        item.captured &&
        item.kind === "video" &&
        (item.durationMs === null ||
          item.durationMs > MAX_CAPTURED_VIDEO_MS)
      ) {
        setMedia((current) =>
          current.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  status: "failed",
                  error: "Captured videos must be 60 seconds or shorter.",
                }
              : entry,
          ),
        );
        allUploaded = false;
        continue;
      }
      if (
        item.sizeBytes === null ||
        item.sizeBytes >
          (item.kind === "photo" ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES)
      ) {
        setMedia((current) =>
          current.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  status: "failed",
                  error: "The file exceeds its upload size limit.",
                }
              : entry,
          ),
        );
        allUploaded = false;
        continue;
      }

      const controller = new AbortController();
      setUploadController(controller);
      setMedia((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? { ...entry, status: "uploading", progress: 0, error: undefined }
            : entry,
        ),
      );
      try {
        const headers: Record<string, string> = {};
        if (user && accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        } else if (currentReporterToken) {
          headers["X-Anonymous-Reporter-Token"] = currentReporterToken;
        }
        const result = await new File(item.uri).upload(
          getApiUrl(`/incidents/${encodeURIComponent(incidentId)}/media`),
          {
            uploadType: UploadType.MULTIPART,
            fieldName: "files",
            mimeType: item.mimeType,
            headers,
            signal: controller.signal,
            onProgress: ({ bytesSent, totalBytes }) => {
              const progress =
                totalBytes > 0
                  ? Math.min(100, Math.round((bytesSent / totalBytes) * 100))
                  : 0;
              setMedia((current) =>
                current.map((entry) =>
                  entry.id === item.id ? { ...entry, progress } : entry,
                ),
              );
            },
          },
        );
        if (result.status < 200 || result.status >= 300) {
          throw new ApiError(
            uploadErrorMessage(result.body, result.status),
            result.status,
          );
        }
        setMedia((current) =>
          current.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: "uploaded", progress: 100, error: undefined }
              : entry,
          ),
        );
      } catch (uploadError) {
        const canceled =
          uploadError instanceof Error && uploadError.name === "AbortError";
        const rejectedAnonymousIdentity =
          !user &&
          uploadError instanceof ApiError &&
          uploadError.status === 401;
        if (rejectedAnonymousIdentity) {
          await clearAnonymousReporterToken();
          setReporterToken(null);
          terminalFailure = true;
        }
        const errorMessage = rejectedAnonymousIdentity
          ? "The anonymous upload session was rejected. This report already exists, but the remaining files cannot be attached to it."
          : canceled
            ? "Upload canceled. Retry when you are ready."
            : apiErrorMessage(uploadError);
        setMedia((current) =>
          current.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: "failed", error: errorMessage }
              : entry,
          ),
        );
        allUploaded = false;
        if (canceled || rejectedAnonymousIdentity) break;
      } finally {
        setUploadController(null);
      }
    }

    return { allUploaded, terminalFailure };
  }

  async function submitReport() {
    if (busy || receiptId) return;
    setError("");

    if (!reportId && !validateReport()) return;

    setBusy(true);
    try {
      let nextReportId = reportId;
      let nextReporterToken = reporterToken;
      if (!nextReportId) {
        if (!user) {
          nextReporterToken =
            nextReporterToken ?? (await getAnonymousReporterToken());
          setReporterToken(nextReporterToken);
        }
        const payload = validateReport();
        if (!payload) return;
        const incident = await createIncident(
          payload,
          user ? accessToken ?? undefined : undefined,
          user ? undefined : nextReporterToken ?? undefined,
        );
        nextReportId = incident.id;
        setReportId(incident.id);
      }

      if (nextReportId && media.length > 0) {
        const uploadResult = await uploadPendingMedia(
          nextReportId,
          user ? null : nextReporterToken,
        );
        if (!uploadResult.allUploaded) {
          if (uploadResult.terminalFailure) {
            setCanFinishWithoutMedia(true);
            setError(
              "Your report exists, but the anonymous upload session was rejected. You can finish this report without the remaining files; submit a new report if you need to attach them.",
            );
          } else {
            setError(
              "Your report was created, but one or more files did not upload. Retry failed uploads below; the report will not be duplicated.",
            );
          }
          return;
        }
      }
      if (nextReportId) setReceiptId(nextReportId);
    } catch (submitError) {
      if (
        submitError instanceof ApiError &&
        submitError.status === 401 &&
        !user
      ) {
        await clearAnonymousReporterToken();
        setReporterToken(null);
        setError(
          "Your anonymous reporting session expired. No report was created; submit again to start a new session.",
        );
      } else {
        setError(apiErrorMessage(submitError));
      }
    } finally {
      setBusy(false);
    }
  }

  function startAnotherReport() {
    setDistrict("");
    setMunicipality("");
    setWard("");
    setLocality("");
    setCategory("road");
    setTitle("");
    setDescription("");
    setLatitude(null);
    setLongitude(null);
    setMedia([]);
    setReportId(null);
    setReceiptId(null);
    setCanFinishWithoutMedia(false);
    setError("");
    setMediaError("");
  }

  if (Platform.OS === "web") {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <View style={styles.stateCard}>
          <Ionicons name="phone-portrait-outline" size={28} color={colors.brand} />
          <Text style={styles.sectionTitle}>Use the mobile app to report</Text>
          <Text style={styles.helper}>
            Native reporting uses secure on-device storage for anonymous
            reporter identity and media uploads.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (receiptId) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <View style={styles.receiptCard}>
          <View style={styles.receiptIcon}>
            <Ionicons name="checkmark" size={30} color={colors.brandDark} />
          </View>
          <Text style={styles.eyebrow}>REPORT SUBMITTED</Text>
          <Text style={styles.receiptTitle}>Thanks for helping your community</Text>
          <Text style={styles.helper}>
            Your report is pending administrator review. It will appear publicly
            after verification.
          </Text>
          <Text style={styles.reference}>Reference: {receiptId}</Text>
          <Link
            href={{
              pathname: "/incidents/[incidentId]",
              params: { incidentId: receiptId },
            }}
            asChild
          >
            <Pressable style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>View report</Text>
            </Pressable>
          </Link>
          <Pressable
            accessibilityRole="button"
            onPress={startAnotherReport}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>Submit another report</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={styles.eyebrow}>SHARE A COMMUNITY UPDATE</Text>
            <Text style={styles.heading}>Report an issue</Text>
            <Text style={styles.helper}>
              Share a clear description so neighbors and administrators can
              understand what is happening.
            </Text>
          </View>

          <View style={styles.quotaNotice}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={colors.brandDark}
            />
            <Text style={styles.quotaText}>
              Each reporter can submit up to 2 reports per Nepal calendar day.
              Reports are reviewed before verification.
            </Text>
          </View>

          {!ready ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color={colors.brand} />
              <Text style={styles.helper}>Checking your account…</Text>
            </View>
          ) : (
            <>
              <View style={styles.formCard}>
                <Text style={styles.sectionTitle}>What happened?</Text>
                <Field
                  label="Report title"
                  maxLength={200}
                  onChangeText={setTitle}
                  placeholder="A short, specific title"
                  value={title}
                  editable={!reportId}
                />
                <Field
                  label="Description"
                  maxLength={5000}
                  multiline
                  onChangeText={setDescription}
                  placeholder="Describe the issue, when it began, and how it affects the area."
                  value={description}
                  editable={!reportId}
                />
                <Text style={styles.counter}>
                  {description.length}/5,000 characters
                </Text>

                <Text style={styles.fieldLabel}>Category</Text>
                <View style={styles.categoryGrid}>
                  {categories.map((option) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: category === option }}
                      disabled={Boolean(reportId)}
                      key={option}
                      onPress={() => setCategory(option)}
                      style={[
                        styles.categoryOption,
                        category === option && styles.categoryOptionSelected,
                      ]}
                    >
                      <Ionicons
                        name={categoryIcons[option]}
                        size={17}
                        color={
                          category === option ? colors.brandDark : colors.muted
                        }
                      />
                      <Text
                        style={[
                          styles.categoryText,
                          category === option && styles.categoryTextSelected,
                        ]}
                      >
                        {formatCategory(option)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.formCard}>
                <Text style={styles.sectionTitle}>Where is it?</Text>
                <OptionField
                  label="District"
                  value={district}
                  options={districts}
                  placeholder="Search district"
                  disabled={Boolean(reportId)}
                  onChange={(value) => {
                    setDistrict(value);
                    setMunicipality("");
                    setWard("");
                  }}
                  onSelect={(value) => {
                    setDistrict(value);
                    setMunicipality("");
                    setWard("");
                  }}
                />
                <OptionField
                  label="Municipality"
                  value={municipality}
                  options={municipalities}
                  placeholder={district ? "Search municipality" : "Choose a district first"}
                  disabled={!district || Boolean(reportId)}
                  onChange={(value) => {
                    setMunicipality(value);
                    setWard("");
                  }}
                  onSelect={(value) => {
                    setMunicipality(value);
                    setWard("");
                  }}
                />
                <OptionField
                  label="Ward"
                  value={ward}
                  options={wards.map(String)}
                  placeholder={municipality ? "Choose ward" : "Choose a municipality first"}
                  disabled={!municipality || Boolean(reportId)}
                  onChange={setWard}
                  onSelect={setWard}
                />
                <Field
                  label="Locality"
                  maxLength={200}
                  onChangeText={setLocality}
                  placeholder="Tole, neighborhood, or landmark"
                  value={locality}
                  editable={!reportId}
                />
                <ReportLocationPicker
                  latitude={latitude}
                  longitude={longitude}
                  onChange={(nextLatitude, nextLongitude) => {
                    if (reportId) return;
                    setLatitude(nextLatitude);
                    setLongitude(nextLongitude);
                  }}
                />
              </View>

              <View style={styles.formCard}>
                <View style={styles.mediaHeading}>
                  <View style={styles.mediaHeadingCopy}>
                    <Text style={styles.sectionTitle}>Photos and videos</Text>
                    <Text style={styles.fieldHint}>
                      Optional · up to 10 files · photos 15 MB · videos 100 MB
                    </Text>
                  </View>
                  <Text style={styles.mediaCount}>{media.length}/10</Text>
                </View>
                <View style={styles.mediaActions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={Boolean(reportId) || busy || media.length >= 10}
                    onPress={() => void chooseMedia()}
                    style={styles.mediaButton}
                  >
                    <Ionicons
                      name="images-outline"
                      size={17}
                      color={colors.brand}
                    />
                    <Text style={styles.mediaButtonText}>Choose files</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={Boolean(reportId) || busy || media.length >= 10}
                    onPress={() => setCameraVisible(true)}
                    style={styles.mediaButton}
                  >
                    <Ionicons
                      name="camera-outline"
                      size={17}
                      color={colors.brand}
                    />
                    <Text style={styles.mediaButtonText}>Use camera</Text>
                  </Pressable>
                </View>
                {media.map((item) => (
                  <MediaRow
                    key={item.id}
                    item={item}
                    locked={Boolean(reportId)}
                    onRemove={() => removeMedia(item.id)}
                  />
                ))}
                {mediaError ? (
                  <Text accessibilityRole="alert" style={styles.errorText}>
                    {mediaError}
                  </Text>
                ) : null}
                {reportId && failedCount > 0 ? (
                  <Text style={styles.uploadNote}>
                    {uploadedCount} of {media.length} files uploaded.
                    {canFinishWithoutMedia
                      ? `${failedCount} could not be attached.`
                      : `${failedCount} need retry.`}
                  </Text>
                ) : null}
              </View>

              {error ? (
                <View style={styles.errorBanner}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={18}
                    color={colors.danger}
                  />
                  <Text accessibilityRole="alert" style={styles.errorText}>
                    {error}
                  </Text>
                </View>
              ) : null}

              {busy && uploadController ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => uploadController.abort()}
                  style={styles.cancelUpload}
                >
                  <Text style={styles.cancelUploadText}>Cancel current upload</Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => {
                  if (canFinishWithoutMedia && reportId) {
                    setReceiptId(reportId);
                    return;
                  }
                  void submitReport();
                }}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.pressed,
                  busy && styles.disabledButton,
                ]}
              >
                {busy ? (
                  <ActivityIndicator color={colors.surface} />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    {canFinishWithoutMedia
                      ? "Finish without remaining media"
                      : reportId
                        ? "Retry failed uploads"
                        : "Submit report"}
                  </Text>
                )}
              </Pressable>
              <Text style={styles.disclaimer}>
                Reports are community information, not an emergency-response
                service.
              </Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <CameraCaptureModal
        visible={cameraVisible}
        onClose={() => setCameraVisible(false)}
        onCapture={(capture) => void addCapturedMedia(capture)}
      />
    </SafeAreaView>
  );
}

function Field({
  label,
  editable = true,
  maxLength,
  multiline = false,
  onChangeText,
  placeholder,
  value,
}: {
  label: string;
  editable?: boolean;
  maxLength?: number;
  multiline?: boolean;
  onChangeText: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        editable={editable}
        maxLength={maxLength}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={[styles.input, multiline && styles.multilineInput]}
        textAlignVertical={multiline ? "top" : "center"}
        value={value}
      />
    </View>
  );
}

function OptionField({
  label,
  value,
  options,
  placeholder,
  disabled,
  onChange,
  onSelect,
}: {
  label: string;
  value: string;
  options: string[];
  placeholder: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onSelect: (value: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const suggestions =
    focused && value.trim()
      ? options
          .filter((option) =>
            option.toLocaleLowerCase().includes(value.trim().toLocaleLowerCase()),
          )
          .slice(0, 7)
      : [];

  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        editable={!disabled}
        onBlur={() => setTimeout(() => setFocused(false), 120)}
        onChangeText={(text) => {
          onChange(text);
          setFocused(true);
        }}
        onFocus={() => setFocused(true)}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={styles.input}
        value={value}
      />
      {suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          {suggestions.map((option) => (
            <Pressable
              accessibilityRole="button"
              key={option}
              onPress={() => {
                onSelect(option);
                setFocused(false);
              }}
              style={styles.suggestion}
            >
              <Text style={styles.suggestionText}>{option}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function MediaRow({
  item,
  locked,
  onRemove,
}: {
  item: ReportMedia;
  locked: boolean;
  onRemove: () => void;
}) {
  return (
    <View style={styles.mediaRow}>
      {item.kind === "photo" ? (
        <Image source={{ uri: item.uri }} style={styles.thumbnail} />
      ) : (
        <View style={styles.videoThumbnail}>
          <Ionicons name="play" size={18} color={colors.brandDark} />
        </View>
      )}
      <View style={styles.mediaInfo}>
        <Text style={styles.mediaName} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.mediaStatus}>
          {item.status === "uploaded"
            ? "Uploaded"
            : item.status === "uploading"
              ? `Uploading · ${item.progress}%`
              : item.status === "failed"
                ? item.error ?? "Upload failed · retry available"
                : `${item.kind === "photo" ? "Photo" : "Video"} · ${Math.ceil((item.sizeBytes ?? 0) / (1024 * 1024))} MB`}
        </Text>
        {item.status === "uploading" ? (
          <View style={styles.progressTrack}>
            <View
              style={[styles.progressBar, { width: `${item.progress}%` }]}
            />
          </View>
        ) : null}
      </View>
      {!locked ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.name}`}
          onPress={onRemove}
          style={styles.removeMedia}
        >
          <Ionicons name="close-circle" size={20} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 32,
    gap: 14,
  },
  header: {
    gap: 7,
  },
  eyebrow: {
    color: colors.brand,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  heading: {
    color: colors.ink,
    fontSize: 29,
    lineHeight: 35,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  helper: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  quotaNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: 13,
    backgroundColor: colors.brandSoft,
  },
  quotaText: {
    flex: 1,
    color: colors.brandDark,
    fontSize: 11,
    lineHeight: 16,
  },
  formCard: {
    gap: 13,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
  },
  fieldHint: {
    color: colors.muted,
    fontSize: 10,
    lineHeight: 15,
  },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
    color: colors.ink,
    fontSize: 13,
  },
  multilineInput: {
    minHeight: 115,
    paddingTop: 12,
  },
  counter: {
    marginTop: -7,
    color: colors.muted,
    fontSize: 10,
    textAlign: "right",
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  categoryOption: {
    minHeight: 37,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  categoryOptionSelected: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  categoryText: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "600",
  },
  categoryTextSelected: {
    color: colors.brandDark,
    fontWeight: "800",
  },
  suggestions: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  suggestion: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  suggestionText: {
    color: colors.ink,
    fontSize: 12,
  },
  mediaHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  mediaHeadingCopy: {
    flex: 1,
    gap: 4,
  },
  mediaCount: {
    color: colors.brandDark,
    fontSize: 12,
    fontWeight: "800",
  },
  mediaActions: {
    flexDirection: "row",
    gap: 9,
  },
  mediaButton: {
    flex: 1,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  mediaButtonText: {
    color: colors.brandDark,
    fontSize: 11,
    fontWeight: "800",
  },
  mediaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  thumbnail: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: colors.neutralSoft,
  },
  videoThumbnail: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: colors.brandSoft,
  },
  mediaInfo: {
    flex: 1,
    gap: 4,
  },
  mediaName: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "700",
  },
  mediaStatus: {
    color: colors.muted,
    fontSize: 10,
    lineHeight: 14,
  },
  progressTrack: {
    height: 3,
    overflow: "hidden",
    borderRadius: 2,
    backgroundColor: colors.neutralSoft,
  },
  progressBar: {
    height: "100%",
    backgroundColor: colors.brand,
  },
  removeMedia: {
    padding: 3,
  },
  uploadNote: {
    color: colors.danger,
    fontSize: 11,
    lineHeight: 16,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: 13,
    backgroundColor: colors.dangerSoft,
  },
  errorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 12,
    lineHeight: 17,
  },
  cancelUpload: {
    alignSelf: "center",
    paddingVertical: 8,
  },
  cancelUploadText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "700",
  },
  primaryButton: {
    minHeight: 49,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.brand,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: "800",
  },
  secondaryButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  secondaryButtonText: {
    color: colors.brandDark,
    fontSize: 13,
    fontWeight: "800",
  },
  pressed: {
    opacity: 0.78,
  },
  disabledButton: {
    opacity: 0.65,
  },
  disclaimer: {
    color: colors.muted,
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
  },
  stateCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
  },
  receiptCard: {
    flex: 1,
    justifyContent: "center",
    gap: 14,
    padding: 24,
  },
  receiptIcon: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: colors.brandSoft,
  },
  receiptTitle: {
    color: colors.ink,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800",
  },
  reference: {
    color: colors.muted,
    fontSize: 11,
  },
});
