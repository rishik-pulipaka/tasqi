import { ChevronRight, Eye, EyeOff, LockKeyhole, Mail, PawPrint, UserRound } from "lucide-react-native"
import { useState } from "react"
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native"
import Animated, { FadeInDown } from "react-native-reanimated"
import Pet from "../components/Pet"
import Text from "../components/Text"
import { useApp } from "../context/AppContext"
import { signIn, signUp } from "../services/backend"
import { colors, fonts, shadow, type } from "../theme"

// The login screen. Two modes: sign in with an existing account, or create
// a new one. Creating an account asks for a first and last name (the app
// greets you by first name), a pet name (your pet is actually yours now),
// a unique username, an email, and a password.
export default function LoginScreen() {
  const { signInAs } = useApp()
  const [mode, setMode] = useState<"signin" | "signup">("signin")
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [petName, setPetName] = useState("")
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit =
    !busy &&
    (mode === "signin"
      ? !!email.trim() && !!password
      : !!firstName.trim() && !!lastName.trim() && !!username.trim() && !!email.trim() && password.length >= 6)

  // Signs in or creates the account, then hands the profile to the app.
  const submit = async () => {
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    const result =
      mode === "signin"
        ? await signIn(email, password)
        : await signUp({ firstName, lastName, petName, username, email, password })
    setBusy(false)
    if ("error" in result) {
      setError(result.error)
      return
    }
    signInAs(result.profile)
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* The card rises in softly when the screen opens */}
        <Animated.View entering={FadeInDown.duration(420)} style={styles.card}>
          <View style={styles.brand}>
            <View style={styles.petBox}>
              <View style={{ transform: [{ translateY: 8 }] }}>
                <Pet small />
              </View>
            </View>
            <Text style={type.eyebrow}>Welcome to Tasqi</Text>
            <Text style={[type.h1, { fontSize: 28, textAlign: "center" }]}>
              {mode === "signin" ? "Good to see you" : "Join Tasqi"}
            </Text>
            <Text style={styles.brandCopy}>
              {mode === "signin"
                ? "Log in to check on your pet and keep your momentum going."
                : "Make your account, name your pet, and start finishing things together."}
            </Text>
          </View>

          <View style={styles.form}>
            {mode === "signup" ? (
              <>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>First name</Text>
                    <View style={styles.input}>
                      <TextInput
                        autoCapitalize="words"
                        onChangeText={setFirstName}
                        placeholder="First"
                        placeholderTextColor="#aaa6b2"
                        style={styles.textInput}
                        value={firstName}
                      />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Last name</Text>
                    <View style={styles.input}>
                      <TextInput
                        autoCapitalize="words"
                        onChangeText={setLastName}
                        placeholder="Last"
                        placeholderTextColor="#aaa6b2"
                        style={styles.textInput}
                        value={lastName}
                      />
                    </View>
                  </View>
                </View>

                <Text style={[styles.label, { marginTop: 15 }]}>Pet name</Text>
                <View style={styles.input}>
                  <PawPrint color={colors.lavender} size={19} />
                  <TextInput
                    autoCapitalize="words"
                    onChangeText={setPetName}
                    placeholder="What is your pet called?"
                    placeholderTextColor="#aaa6b2"
                    style={styles.textInput}
                    value={petName}
                  />
                </View>

                <Text style={[styles.label, { marginTop: 15 }]}>Username</Text>
                <View style={styles.input}>
                  <UserRound color={colors.lavender} size={19} />
                  <TextInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    onChangeText={setUsername}
                    placeholder="Pick a unique username"
                    placeholderTextColor="#aaa6b2"
                    style={styles.textInput}
                    value={username}
                  />
                </View>
              </>
            ) : null}

            <Text style={[styles.label, mode === "signup" && { marginTop: 15 }]}>Email</Text>
            <View style={styles.input}>
              <Mail color={colors.lavender} size={19} />
              <TextInput
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                onChangeText={setEmail}
                placeholder="Enter your email"
                placeholderTextColor="#aaa6b2"
                style={styles.textInput}
                value={email}
              />
            </View>

            <Text style={[styles.label, { marginTop: 15 }]}>Password</Text>
            <View style={styles.input}>
              <LockKeyhole color={colors.lavender} size={19} />
              <TextInput
                autoCapitalize="none"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                onChangeText={setPassword}
                onSubmitEditing={submit}
                placeholder={mode === "signin" ? "Enter your password" : "At least 6 characters"}
                placeholderTextColor="#aaa6b2"
                returnKeyType="go"
                secureTextEntry={!showPassword}
                style={styles.textInput}
                value={password}
              />
              <Pressable
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                hitSlop={6}
                onPress={() => setShowPassword((visible) => !visible)}
                style={styles.eye}
              >
                {showPassword ? (
                  <EyeOff color={colors.muted} size={18} />
                ) : (
                  <Eye color={colors.muted} size={18} />
                )}
              </Pressable>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Pressable
              disabled={!canSubmit}
              onPress={submit}
              style={({ pressed }) => [
                styles.button,
                pressed && { backgroundColor: colors.coralDark },
                !canSubmit && styles.buttonDisabled,
              ]}
            >
              <Text style={styles.buttonText}>{busy ? "One sec..." : mode === "signin" ? "Login" : "Create account"}</Text>
              <ChevronRight color="#fff" size={20} />
            </Pressable>

            <Pressable
              onPress={() => {
                setMode(mode === "signin" ? "signup" : "signin")
                setError(null)
              }}
              style={styles.switcher}
            >
              <Text style={styles.switcherText}>
                {mode === "signin" ? "New here? Create an account" : "Already have an account? Log in"}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  scroll: { flexGrow: 1, justifyContent: "center", paddingVertical: 28, paddingHorizontal: 24 },
  card: {
    padding: 22,
    paddingTop: 26,
    paddingBottom: 20,
    backgroundColor: "rgba(255,253,247,0.94)",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 28,
    ...shadow(colors.ink, 0.13, 27, 22, 6),
  },
  brand: { alignItems: "center" },
  petBox: {
    width: 102,
    height: 102,
    marginTop: -10,
    marginBottom: 12,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: colors.lavenderSoft,
    borderWidth: 1,
    borderColor: "#d8d4f1",
    borderRadius: 32,
  },
  brandCopy: {
    maxWidth: 280,
    marginTop: 9,
    color: colors.muted,
    fontSize: 12.5,
    lineHeight: 19,
    textAlign: "center",
  },
  form: { marginTop: 24 },
  row: { flexDirection: "row", gap: 10 },
  label: {
    marginLeft: 2,
    marginBottom: 7,
    color: colors.muted,
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  input: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
  },
  textInput: { flex: 1, minWidth: 0, padding: 0, color: colors.ink, fontFamily: fonts.body, fontSize: 16 },
  eye: { width: 38, height: 38, marginRight: -7, alignItems: "center", justifyContent: "center" },
  error: { marginTop: 14, color: colors.coral, fontFamily: fonts.semibold, fontSize: 13, textAlign: "center" },
  button: {
    minHeight: 52,
    marginTop: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingLeft: 20,
    paddingRight: 16,
    backgroundColor: colors.coral,
    borderRadius: 18,
    ...shadow(colors.coral, 0.26, 11, 10, 4),
  },
  buttonDisabled: { opacity: 0.48, shadowOpacity: 0, elevation: 0 },
  buttonText: { color: "#fff", fontFamily: fonts.bold, fontSize: 16, letterSpacing: 0.2 },
  switcher: { marginTop: 16, alignItems: "center", paddingVertical: 4 },
  switcherText: { color: colors.lavender, fontFamily: fonts.semibold, fontSize: 13 },
})
