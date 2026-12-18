import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import IncidentCard from "@/components/IncidentCard";
import { colors } from "@/constants/Colors";
import {
  deleteMyAccount,
  getMyIncidents,
  type Incident,
} from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";

type FormMode = "sign-in" | "register" | "verify";

export default function AccountScreen() {
  const {
    accessToken,
    ready,
    resendVerification,
    retrySession,
    sessionError,
    signIn,
    signOut,
    supported,
    user,
    register,
    verifyEmail,
  } = useAuth();
  const [mode, setMode] = useState<FormMode>("sign-in");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [myIncidents, setMyIncidents] = useState<Incident[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentsError, setIncidentsError] = useState("");
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user || !accessToken) {
      setMyIncidents([]);
      setIncidentsError("");
      return () => {
        active = false;
      };
    }

    setIncidentsLoading(true);
    setIncidentsError("");
    void getMyIncidents(accessToken)
      .then((incidents) => {
        if (active) setMyIncidents(incidents);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setIncidentsError(
            loadError instanceof Error
              ? loadError.message
              : "Your reports could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (active) setIncidentsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken, user?.id]);

  async function submit() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (mode === "sign-in") {
        await signIn(email.trim(), password);
      } else if (mode === "register") {
        await register(email.trim(), password, displayName.trim());
        setMode("verify");
        setNotice("We sent a six-digit verification code to your email.");
      } else {
        await verifyEmail(email.trim(), code.trim());
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Couldn't complete that request. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const status = await resendVerification(email.trim(), password);
      setNotice(
        status === "already_verified"
          ? "This email is already verified. Sign in to continue."
          : "A new verification code has been sent.",
      );
    } catch (resendError) {
      setError(
        resendError instanceof Error
          ? resendError.message
          : "Couldn't send a new code. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signOutFromAccount() {
    setError("");
    setBusy(true);
    try {
      await signOut();
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? `Signed out on this device, but the saved session could not be removed: ${signOutError.message}`
          : "Signed out on this device, but the saved session could not be removed.",
      );
    } finally {
      setBusy(false);
    }
  }

  function confirmSignOut() {
    Alert.alert(
      "Sign out?",
      "You will need to sign in again to manage your account and reports.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: () => void signOutFromAccount(),
        },
      ],
    );
  }

  function confirmAccountDeletion() {
    Alert.alert(
      "Permanently delete your account?",
      "Your account cannot be restored. Your reports remain, with your reporter identity removed.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () => {
            setDeletePassword("");
            setDeleteConfirmation("");
            setDeleteError("");
            setDeleteModalVisible(true);
          },
        },
      ],
    );
  }

  async function deleteAccount() {
    if (!accessToken || deleteConfirmation !== "DELETE" || !deletePassword) {
      setDeleteError(
        "Type DELETE and enter your current password to continue.",
      );
      return;
    }
    setDeleteBusy(true);
    setDeleteError("");
    let accountDeleted = false;
    try {
      await deleteMyAccount(accessToken, deletePassword);
      accountDeleted = true;
      await signOut();
      setDeleteModalVisible(false);
      setDeletePassword("");
      setDeleteConfirmation("");
      setNotice("Your account has been permanently deleted.");
    } catch (deleteError) {
      if (accountDeleted) {
        setDeleteModalVisible(false);
        setDeletePassword("");
        setDeleteConfirmation("");
        setNotice(
          "Your account was deleted, but this device couldn't remove the saved session. It may return until the token expires.",
        );
      } else {
        setDeleteError(
          deleteError instanceof Error
            ? deleteError.message
            : "The account could not be deleted. Please try again.",
        );
      }
    } finally {
      setDeleteBusy(false);
    }
  }

  function changeMode(nextMode: FormMode) {
    setMode(nextMode);
    setError("");
    setNotice("");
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
            <View style={styles.eyebrowRow}>
              <Ionicons
                name="person-circle-outline"
                color={colors.brand}
                size={17}
              />
              <Text style={styles.eyebrow}>YOUR ACCOUNT</Text>
            </View>
            <Text style={styles.heading}>
              {user ? "Your community account" : "Welcome"}
            </Text>
            <Text style={styles.description}>
              {user
                ? "Manage your signed-in session."
                : "Sign in or create an account to take part in your community."}
            </Text>
          </View>

          {!supported ? (
            <View style={styles.stateCard}>
              <Ionicons
                name="phone-portrait-outline"
                size={26}
                color={colors.brand}
              />
              <Text style={styles.stateTitle}>Use the mobile app to sign in</Text>
              <Text style={styles.stateBody}>
                Account sessions are stored in iOS Keychain or Android Keystore.
                Sign-in is disabled in this web preview.
              </Text>
            </View>
          ) : !ready ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color={colors.brand} />
              <Text style={styles.stateBody}>Checking your session…</Text>
            </View>
          ) : user ? (
            <View style={styles.accountCard}>
              <View style={styles.accountIcon}>
                <Ionicons
                  name="person-outline"
                  size={23}
                  color={colors.brandDark}
                />
              </View>
              <Text style={styles.accountName}>{user.display_name}</Text>
              <Text style={styles.accountEmail}>{user.email}</Text>
              <View style={styles.rolePill}>
                <Text style={styles.roleText}>
                  {user.role === "admin" ? "Administrator" : "Community member"}
                </Text>
              </View>
              {sessionError ? (
                <Text style={styles.warningText}>{sessionError}</Text>
              ) : null}
              <ActionButton
                label="Sign out"
                loading={busy}
                onPress={confirmSignOut}
                secondary
              />
              {user.role === "admin" ? (
                <View style={styles.adminLinks}>
                  <Text style={styles.sectionTitle}>Administration</Text>
                  <AdminLink href="/admin" label="Admin dashboard" icon="grid-outline" />
                  <AdminLink
                    href="/admin/reports"
                    label="Review reports"
                    icon="document-text-outline"
                  />
                  <AdminLink
                    href="/admin/audit"
                    label="Audit log"
                    icon="time-outline"
                  />
                </View>
              ) : null}
              <View style={styles.myReports}>
                <View style={styles.reportsHeading}>
                  <Text style={styles.sectionTitle}>Your reports</Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={incidentsLoading}
                    onPress={() => {
                      if (!accessToken) return;
                      setIncidentsLoading(true);
                      setIncidentsError("");
                      void getMyIncidents(accessToken)
                        .then(setMyIncidents)
                        .catch((loadError: unknown) =>
                          setIncidentsError(
                            loadError instanceof Error
                              ? loadError.message
                              : "Your reports could not be loaded.",
                          ),
                        )
                        .finally(() => setIncidentsLoading(false));
                    }}
                  >
                    <Ionicons
                      name="refresh-outline"
                      size={18}
                      color={colors.brand}
                    />
                  </Pressable>
                </View>
                {incidentsLoading ? (
                  <ActivityIndicator color={colors.brand} />
                ) : incidentsError ? (
                  <Text style={styles.warningText}>{incidentsError}</Text>
                ) : myIncidents.length ? (
                  <View style={styles.incidentList}>
                    {myIncidents.map((incident) => (
                      <IncidentCard incident={incident} key={incident.id} />
                    ))}
                  </View>
                ) : (
                  <Text style={styles.accountHelp}>
                    Reports you submit while signed in will appear here.
                  </Text>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={confirmAccountDeletion}
                style={styles.deleteButton}
              >
                <Text style={styles.deleteButtonText}>Delete account</Text>
              </Pressable>
            </View>
          ) : accessToken && sessionError ? (
            <View style={styles.stateCard}>
              <Ionicons
                name="cloud-offline-outline"
                size={26}
                color={colors.muted}
              />
              <Text style={styles.stateTitle}>Couldn’t check your session</Text>
              <Text style={styles.stateBody}>{sessionError}</Text>
              <ActionButton
                label="Try again"
                onPress={() => void retrySession()}
                secondary
              />
            </View>
          ) : (
            <View style={styles.formCard}>
              <View style={styles.modeHeading}>
                <Text style={styles.formTitle}>
                  {mode === "sign-in"
                    ? "Sign in"
                    : mode === "register"
                      ? "Create your account"
                      : "Verify your email"}
                </Text>
                {mode !== "verify" ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      changeMode(mode === "sign-in" ? "register" : "sign-in")
                    }
                    disabled={busy}
                  >
                    <Text style={styles.modeLink}>
                      {mode === "sign-in" ? "Create account" : "Sign in"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {mode === "register" ? (
                <FormField
                  autoCapitalize="words"
                  label="Display name"
                  onChangeText={setDisplayName}
                  placeholder="Your name"
                  value={displayName}
                />
              ) : null}

              {mode === "verify" ? (
                <View style={styles.verifyAddress}>
                  <Text style={styles.fieldLabel}>Email</Text>
                  <Text style={styles.verifyEmail}>{email}</Text>
                </View>
              ) : (
                <FormField
                  autoCapitalize="none"
                  keyboardType="email-address"
                  label="Email"
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  value={email}
                />
              )}

              {mode !== "verify" ? (
                <FormField
                  autoCapitalize="none"
                  label="Password"
                  onChangeText={setPassword}
                  placeholder={
                    mode === "register" ? "At least 12 characters" : "Password"
                  }
                  secureTextEntry
                  value={password}
                />
              ) : (
                <FormField
                  autoCapitalize="none"
                  keyboardType="number-pad"
                  label="Six-digit code"
                  maxLength={6}
                  onChangeText={setCode}
                  placeholder="000000"
                  value={code}
                />
              )}

              {mode === "register" ? (
                <Text style={styles.helperText}>
                  Use 12 or more characters with uppercase, lowercase, a number,
                  and a symbol.
                </Text>
              ) : null}

              {error ? (
                <View style={styles.errorBanner}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={17}
                    color={colors.danger}
                  />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
              {sessionError ? (
                <View style={styles.noticeBanner}>
                  <Ionicons
                    name="information-circle-outline"
                    size={17}
                    color={colors.brandDark}
                  />
                  <Text style={styles.noticeText}>{sessionError}</Text>
                </View>
              ) : null}
              {notice ? (
                <View style={styles.noticeBanner}>
                  <Ionicons
                    name="mail-outline"
                    size={17}
                    color={colors.brandDark}
                  />
                  <Text style={styles.noticeText}>{notice}</Text>
                </View>
              ) : null}

              <ActionButton
                label={
                  mode === "sign-in"
                    ? "Sign in"
                    : mode === "register"
                      ? "Create account"
                      : "Verify and continue"
                }
                loading={busy}
                onPress={() => void submit()}
              />
              {mode === "verify" ? (
                <View style={styles.verifyActions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void resendCode()}
                  >
                    <Text style={styles.modeLink}>Send a new code</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => changeMode("sign-in")}
                  >
                    <Text style={styles.subtleLink}>Back to sign in</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          )}

          <Text style={styles.disclaimer}>
            Community information only — not an emergency-response service.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
      <Modal
        animationType="fade"
        onRequestClose={() => {
          if (!deleteBusy) setDeleteModalVisible(false);
        }}
        transparent
        visible={deleteModalVisible}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.deleteModal}>
            <Text style={styles.deleteTitle}>Confirm account deletion</Text>
            <Text style={styles.deleteDescription}>
              Type DELETE and enter your password. This action is permanent.
            </Text>
            <Text style={styles.fieldLabel}>Confirmation</Text>
            <TextInput
              accessibilityLabel="Type DELETE to confirm"
              autoCapitalize="characters"
              editable={!deleteBusy}
              onChangeText={setDeleteConfirmation}
              placeholder="DELETE"
              placeholderTextColor={colors.muted}
              style={styles.input}
              value={deleteConfirmation}
            />
            <Text style={styles.fieldLabel}>Current password</Text>
            <TextInput
              accessibilityLabel="Current password"
              autoCapitalize="none"
              editable={!deleteBusy}
              onChangeText={setDeletePassword}
              placeholder="Enter your password"
              placeholderTextColor={colors.muted}
              secureTextEntry
              style={styles.input}
              value={deletePassword}
            />
            {deleteError ? (
              <Text accessibilityRole="alert" style={styles.warningText}>
                {deleteError}
              </Text>
            ) : null}
            <View style={styles.deleteActions}>
              <Pressable
                accessibilityRole="button"
                disabled={deleteBusy}
                onPress={() => setDeleteModalVisible(false)}
                style={[styles.modalButton, styles.cancelDeleteButton]}
              >
                <Text style={styles.cancelDeleteText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={deleteBusy}
                onPress={() => void deleteAccount()}
                style={[styles.modalButton, styles.confirmDeleteButton]}
              >
                {deleteBusy ? (
                  <ActivityIndicator color={colors.surface} />
                ) : (
                  <Text style={styles.confirmDeleteText}>Delete permanently</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function AdminLink({
  href,
  label,
  icon,
}: {
  href: "/admin" | "/admin/reports" | "/admin/audit";
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="button" style={styles.adminLink}>
        <Ionicons name={icon} size={17} color={colors.brand} />
        <Text style={styles.adminLinkText}>{label}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </Pressable>
    </Link>
  );
}

function FormField({
  autoCapitalize,
  keyboardType,
  label,
  maxLength,
  onChangeText,
  placeholder,
  secureTextEntry,
  value,
}: {
  autoCapitalize: "none" | "words";
  keyboardType?: "email-address" | "number-pad";
  label: string;
  maxLength?: number;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  value: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={autoCapitalize}
        autoComplete={secureTextEntry ? "current-password" : "off"}
        keyboardType={keyboardType ?? "default"}
        maxLength={maxLength}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        secureTextEntry={secureTextEntry}
        style={styles.input}
        value={value}
      />
    </View>
  );
}

function ActionButton({
  label,
  loading = false,
  onPress,
  secondary = false,
}: {
  label: string;
  loading?: boolean;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: loading }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        secondary && styles.secondaryButton,
        pressed && styles.pressed,
        loading && styles.disabledButton,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={secondary ? colors.brand : colors.surface} />
      ) : (
        <Text
          style={[
            styles.actionText,
            secondary && styles.secondaryButtonText,
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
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
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 20,
  },
  header: {
    gap: 8,
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  eyebrow: {
    color: colors.brand,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
  },
  heading: {
    color: colors.ink,
    fontSize: 29,
    lineHeight: 35,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  description: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  stateCard: {
    alignItems: "center",
    gap: 10,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  stateTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
  },
  stateBody: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  accountCard: {
    alignItems: "center",
    gap: 10,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  accountIcon: {
    width: 54,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: colors.brandSoft,
  },
  accountName: {
    color: colors.ink,
    fontSize: 19,
    fontWeight: "800",
    textAlign: "center",
  },
  accountEmail: {
    color: colors.muted,
    fontSize: 13,
  },
  rolePill: {
    marginTop: 2,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: colors.neutralSoft,
  },
  roleText: {
    color: colors.brandDark,
    fontSize: 11,
    fontWeight: "700",
  },
  warningText: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
  },
  accountHelp: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  adminLinks: {
    width: "100%",
    gap: 8,
    marginTop: 6,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  adminLink: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  adminLinkText: {
    flex: 1,
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
  },
  myReports: {
    width: "100%",
    gap: 10,
    marginTop: 6,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  reportsHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  incidentList: {
    gap: 9,
  },
  deleteButton: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#EBC7C3",
    borderRadius: 13,
    backgroundColor: colors.dangerSoft,
  },
  deleteButtonText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "800",
  },
  formCard: {
    gap: 15,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  modeHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 1,
  },
  formTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: "800",
  },
  modeLink: {
    color: colors.brand,
    fontSize: 12,
    fontWeight: "800",
  },
  field: {
    gap: 7,
  },
  fieldLabel: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
    color: colors.ink,
    fontSize: 14,
  },
  verifyAddress: {
    gap: 5,
  },
  verifyEmail: {
    color: colors.muted,
    fontSize: 13,
  },
  helperText: {
    marginTop: -7,
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    padding: 11,
    borderRadius: 11,
    backgroundColor: colors.dangerSoft,
  },
  errorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 12,
    lineHeight: 17,
  },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    padding: 11,
    borderRadius: 11,
    backgroundColor: colors.brandSoft,
  },
  noticeText: {
    flex: 1,
    color: colors.brandDark,
    fontSize: 12,
    lineHeight: 17,
  },
  actionButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 13,
    backgroundColor: colors.brand,
  },
  actionText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: "800",
  },
  secondaryButton: {
    minWidth: 135,
    marginTop: 6,
    backgroundColor: colors.brandSoft,
  },
  secondaryButtonText: {
    color: colors.brandDark,
  },
  pressed: {
    opacity: 0.78,
  },
  disabledButton: {
    opacity: 0.65,
  },
  verifyActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  subtleLink: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
  },
  disclaimer: {
    marginTop: "auto",
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: "rgba(12, 31, 26, 0.48)",
  },
  deleteModal: {
    width: "100%",
    maxWidth: 440,
    gap: 12,
    padding: 20,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  deleteTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: "800",
  },
  deleteDescription: {
    marginBottom: 3,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  deleteActions: {
    flexDirection: "row",
    gap: 9,
    marginTop: 4,
  },
  modalButton: {
    flex: 1,
    minHeight: 45,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  cancelDeleteButton: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cancelDeleteText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
  },
  confirmDeleteButton: {
    backgroundColor: colors.danger,
  },
  confirmDeleteText: {
    color: colors.surface,
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
});
