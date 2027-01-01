import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Modal,
  Alert,
  Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';
import { environment } from '../environments/environment';
import { GradientButton } from '../components/ui/GradientButton';
import { radius, spacing } from '../theme/theme';

export const LoginScreen: React.FC = () => {
  const { theme } = useTheme();
  const { login, loginWithOtp } = useAuth();
  const insets = useSafeAreaInsets();

  const [authTab, setAuthTab] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Forgot password modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetStep, setResetStep] = useState<1 | 2>(1);
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleLogin = async () => {
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Please enter your work email.');
      return;
    }
    setLoading(true);
    try {
      if (authTab === 'password') {
        if (!password) {
          setError('Please enter your password.');
          setLoading(false);
          return;
        }
        await login(email, password);
      } else {
        if (!otpSent) {
          const res = await authApi.requestOtp(email.trim());
          setOtpSent(true);
          setInfo(
            res.demoOtp
              ? `${res.message} (Demo OTP: ${res.demoOtp})`
              : res.message || 'OTP sent to your email.'
          );
        } else {
          if (!otpCode.trim()) {
            setError('Enter the 6-digit OTP.');
            setLoading(false);
            return;
          }
          await loginWithOtp(email, otpCode);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async () => {
    if (resetStep === 1) {
      if (!resetEmail.trim()) return;
      try {
        const res = await authApi.forgotPassword(resetEmail.trim());
        setResetStep(2);
        Alert.alert(
          'Reset OTP Sent',
          res.demoOtp
            ? `${res.message}\nDemo OTP: ${res.demoOtp}`
            : res.message
        );
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Could not send reset code.');
      }
    } else {
      try {
        await authApi.resetPassword({
          email: resetEmail.trim(),
          otpCode: resetOtp.trim(),
          newPassword,
        });
        Alert.alert('Success', 'Password reset! You can now sign in.');
        setForgotOpen(false);
        setResetStep(1);
        setResetOtp('');
        setNewPassword('');
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Could not reset password.');
      }
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* Aurora glow background orbs */}
      <LinearGradient
        colors={['#4F46E5', 'rgba(79,70,229,0)']}
        style={[styles.orb, styles.orbTop]}
      />
      <LinearGradient
        colors={['#06B6D4', 'rgba(6,182,212,0)']}
        style={[styles.orb, styles.orbBottom]}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: insets.top + 36, paddingBottom: insets.bottom + 24 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Brand Header */}
          <View style={styles.brandBlock}>
            <LinearGradient
              colors={['#29B6F6', '#6366F1', '#8B5CF6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoRim}
            >
              <View style={styles.logoBox}>
                <Image
                  source={require('../../assets/collabgenics-logo.jpg')}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="contain"
                />
              </View>
            </LinearGradient>
            <Text style={[styles.brandTitle, { color: theme.text }]}>
              Collabgenics HR
            </Text>
            <Text style={[styles.brandSub, { color: theme.textMuted }]}>
              Next-gen workplace, live chat & HD calling
            </Text>
          </View>

          {/* Login Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surfaceGlass, borderColor: theme.border },
            ]}
          >
            {/* Segmented Tabs */}
            <View
              style={[
                styles.segment,
                { backgroundColor: theme.bgElevated, borderColor: theme.border },
              ]}
            >
              {(['password', 'otp'] as const).map((tab) => {
                const active = authTab === tab;
                return (
                  <TouchableOpacity
                    key={tab}
                    style={[
                      styles.segmentBtn,
                      active && { backgroundColor: theme.primary },
                    ]}
                    onPress={() => {
                      setAuthTab(tab);
                      setError('');
                      setInfo('');
                      setOtpSent(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        { color: active ? '#FFFFFF' : theme.textMuted },
                      ]}
                    >
                      {tab === 'password' ? 'Password' : 'Email OTP'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: theme.textSecondary }]}>
              Work Email
            </Text>
            <View
              style={[
                styles.inputWrap,
                { backgroundColor: theme.bgElevated, borderColor: theme.border },
              ]}
            >
              <Ionicons name="mail-outline" size={18} color={theme.textMuted} />
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="you@company.com"
                placeholderTextColor={theme.textMuted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {authTab === 'password' ? (
              <>
                <View style={styles.labelRow}>
                  <Text style={[styles.label, { color: theme.textSecondary }]}>
                    Password
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setResetEmail(email);
                      setForgotOpen(true);
                    }}
                  >
                    <Text style={[styles.linkText, { color: theme.primary }]}>
                      Forgot password?
                    </Text>
                  </TouchableOpacity>
                </View>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: theme.bgElevated, borderColor: theme.border },
                  ]}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={18}
                    color={theme.textMuted}
                  />
                  <TextInput
                    style={[styles.input, { color: theme.text }]}
                    placeholder="Enter your password"
                    placeholderTextColor={theme.textMuted}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                  />
                  <TouchableOpacity onPress={() => setShowPassword((p) => !p)}>
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={theme.textMuted}
                    />
                  </TouchableOpacity>
                </View>
              </>
            ) : otpSent ? (
              <>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  6-Digit OTP
                </Text>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: theme.bgElevated, borderColor: theme.border },
                  ]}
                >
                  <Ionicons name="key-outline" size={18} color={theme.textMuted} />
                  <TextInput
                    style={[styles.input, { color: theme.text, letterSpacing: 6 }]}
                    placeholder="123456"
                    placeholderTextColor={theme.textMuted}
                    value={otpCode}
                    onChangeText={setOtpCode}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                </View>
              </>
            ) : null}

            {error ? (
              <View style={[styles.banner, { backgroundColor: theme.dangerSoft }]}>
                <Ionicons name="alert-circle" size={16} color={theme.danger} />
                <Text style={[styles.bannerText, { color: theme.danger }]}>
                  {error}
                </Text>
              </View>
            ) : null}

            {info ? (
              <View style={[styles.banner, { backgroundColor: theme.successSoft }]}>
                <Ionicons name="checkmark-circle" size={16} color={theme.success} />
                <Text style={[styles.bannerText, { color: theme.success }]}>
                  {info}
                </Text>
              </View>
            ) : null}

            <GradientButton
              title={
                authTab === 'otp' && !otpSent
                  ? 'Send One-Time Code'
                  : 'Sign In to Workspace'
              }
              icon={authTab === 'otp' && !otpSent ? 'paper-plane' : 'arrow-forward'}
              onPress={handleLogin}
              loading={loading}
              colors={theme.gradients.aurora}
              style={{ marginTop: spacing.lg }}
            />
          </View>

          {/* Feature highlights */}
          <View style={styles.featureRow}>
            {[
              { icon: 'chatbubbles-outline' as const, label: 'Team Chat' },
              { icon: 'videocam-outline' as const, label: 'HD Calls' },
              { icon: 'desktop-outline' as const, label: 'Screen Share' },
              { icon: 'notifications-outline' as const, label: 'Live Alerts' },
            ].map((f) => (
              <View
                key={f.label}
                style={[
                  styles.featureChip,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Ionicons name={f.icon} size={14} color={theme.primary} />
                <Text style={[styles.featureText, { color: theme.textSecondary }]}>
                  {f.label}
                </Text>
              </View>
            ))}
          </View>

          {/* Environment Pill */}
          <View style={styles.envRow}>
            <Ionicons name="server-outline" size={12} color={theme.textMuted} />
            <Text style={[styles.envText, { color: theme.textMuted }]}>
              API: {environment.apiBaseUrl}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Forgot Password Modal */}
      <Modal
        visible={forgotOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setForgotOpen(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              Reset Password
            </Text>
            <Text style={[styles.modalSub, { color: theme.textMuted }]}>
              {resetStep === 1
                ? 'Enter your email to receive a reset OTP.'
                : 'Enter the OTP and your new password.'}
            </Text>
            <TextInput
              style={[
                styles.modalInput,
                {
                  backgroundColor: theme.bgElevated,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
              placeholder="Work email"
              placeholderTextColor={theme.textMuted}
              value={resetEmail}
              onChangeText={setResetEmail}
              autoCapitalize="none"
            />
            {resetStep === 2 && (
              <>
                <TextInput
                  style={[
                    styles.modalInput,
                    {
                      backgroundColor: theme.bgElevated,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                  placeholder="OTP Code"
                  placeholderTextColor={theme.textMuted}
                  value={resetOtp}
                  onChangeText={setResetOtp}
                  keyboardType="number-pad"
                />
                <TextInput
                  style={[
                    styles.modalInput,
                    {
                      backgroundColor: theme.bgElevated,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                  placeholder="New Password"
                  placeholderTextColor={theme.textMuted}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                />
              </>
            )}
            <GradientButton
              title={resetStep === 1 ? 'Send Reset OTP' : 'Update Password'}
              onPress={handleForgotSubmit}
              style={{ marginTop: 10 }}
            />
            <TouchableOpacity
              onPress={() => {
                setForgotOpen(false);
                setResetStep(1);
              }}
              style={{ marginTop: 14, alignItems: 'center' }}
            >
              <Text style={{ color: theme.textMuted, fontWeight: '600' }}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  orb: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
    opacity: 0.25,
  },
  orbTop: { top: -80, left: -60 },
  orbBottom: { bottom: -90, right: -80 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: 28,
  },
  logoRim: {
    padding: 2.5,
    borderRadius: 24,
    marginBottom: 14,
    shadowColor: '#29B6F6',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 10,
  },
  logoBox: {
    width: 82,
    height: 82,
    borderRadius: 21.5,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 6,
  },
  brandTitle: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  brandSub: {
    fontSize: 13.5,
    marginTop: 5,
    textAlign: 'center',
  },
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 8,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 4,
    marginBottom: spacing.lg,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 12,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 50,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.sm,
    padding: 10,
    marginTop: 14,
  },
  bannerText: {
    fontSize: 12.5,
    flex: 1,
    fontWeight: '600',
  },
  featureRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
  },
  featureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  featureText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  envRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 18,
  },
  envText: {
    fontSize: 11,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 22,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  modalSub: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 14,
  },
  modalInput: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 46,
    marginBottom: 10,
    fontSize: 14.5,
  },
});
