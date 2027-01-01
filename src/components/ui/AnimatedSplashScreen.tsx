import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  ImageBackground,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface AnimatedSplashScreenProps {
  readyToExit: boolean;
  onFinish: () => void;
}

/**
 * Premium animated launch splash screen showcasing the Collabgenics logo with
 * concentric glowing aura rings, spring scale-in, smooth progress shimmer, and
 * silky fade-out into the workspace.
 */
export const AnimatedSplashScreen: React.FC<AnimatedSplashScreenProps> = ({
  readyToExit,
  onFinish,
}) => {
  const logoScale = useRef(new Animated.Value(0.65)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textTranslate = useRef(new Animated.Value(18)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const minDoneRef = useRef(false);
  const readyRef = useRef(readyToExit);
  const exitedRef = useRef(false);
  readyRef.current = readyToExit;

  const tryExit = () => {
    if (exitedRef.current || !minDoneRef.current || !readyRef.current) return;
    exitedRef.current = true;
    Animated.timing(screenOpacity, {
      toValue: 0,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onFinish());
  };

  useEffect(() => {
    // 1. Logo spring entrance
    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6,
        tension: 65,
        useNativeDriver: true,
      }),
    ]).start();

    // 2. Subtitle reveal
    Animated.sequence([
      Animated.delay(300),
      Animated.parallel([
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.timing(textTranslate, {
          toValue: 0,
          duration: 500,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // 3. Smooth expanding glow rings
    const ringLoop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(ring1, {
            toValue: 1,
            duration: 1900,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(ring1, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.delay(650),
          Animated.timing(ring2, {
            toValue: 1,
            duration: 1900,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(ring2, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      ])
    );
    ringLoop.start();

    // 4. Progress bar fill
    Animated.timing(progress, {
      toValue: 1,
      duration: 1850,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      minDoneRef.current = true;
      tryExit();
    });

    // Hard safety cap: splash can NEVER get stuck even if an animation callback is interrupted
    const safetyTimer = setTimeout(() => {
      minDoneRef.current = true;
      readyRef.current = true;
      tryExit();
    }, 3200);

    return () => {
      ringLoop.stop();
      clearTimeout(safetyTimer);
    };
  }, []);

  useEffect(() => {
    tryExit();
  }, [readyToExit]);

  return (
    <Animated.View style={[styles.root, { opacity: screenOpacity }]}>
      <ImageBackground
        source={require('../../../assets/splash-bg.png')}
        style={styles.bg}
        resizeMode="cover"
      >
        <View style={styles.center}>
          {/* Expanding concentric glow rings */}
          <Animated.View
            style={[
              styles.ring,
              {
                opacity: ring1.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
                transform: [
                  { scale: ring1.interpolate({ inputRange: [0, 1], outputRange: [0.85, 2.05] }) },
                ],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.ring,
              {
                opacity: ring2.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0] }),
                transform: [
                  { scale: ring2.interpolate({ inputRange: [0, 1], outputRange: [0.85, 2.05] }) },
                ],
              },
            ]}
          />

          {/* Glowing Logo Card */}
          <Animated.View
            style={[
              styles.logoOuter,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            <LinearGradient
              colors={['#29B6F6', '#6366F1', '#8B5CF6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoRim}
            >
              <View style={styles.logoInner}>
                <Image
                  source={require('../../../assets/collabgenics-logo.jpg')}
                  style={styles.logoImg}
                  resizeMode="contain"
                />
              </View>
            </LinearGradient>
          </Animated.View>

          {/* Brand subtitle */}
          <Animated.View
            style={{
              opacity: textOpacity,
              transform: [{ translateY: textTranslate }],
              alignItems: 'center',
              marginTop: 28,
            }}
          >
            <Text style={styles.title}>HR PORTAL</Text>
            <Text style={styles.subtitle}>Connect • Collaborate • Grow</Text>
          </Animated.View>
        </View>

        {/* Bottom loading bar */}
        <View style={styles.footer}>
          <View style={styles.progressTrack}>
            <Animated.View
              style={[
                styles.progressFill,
                {
                  width: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                  }),
                },
              ]}
            />
          </View>
          <Text style={styles.footerText}>Powered by Collabgenics</Text>
        </View>
      </ImageBackground>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    backgroundColor: '#060913',
  },
  bg: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#060913',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ring: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 1.5,
    borderColor: '#29B6F6',
    backgroundColor: 'rgba(41, 182, 246, 0.08)',
  },
  logoOuter: {
    shadowColor: '#29B6F6',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.55,
    shadowRadius: 30,
    elevation: 18,
  },
  logoRim: {
    padding: 3,
    borderRadius: 38,
  },
  logoInner: {
    width: 148,
    height: 148,
    borderRadius: 35,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 12,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  title: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 5,
  },
  subtitle: {
    color: 'rgba(148, 163, 184, 0.9)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
    letterSpacing: 0.8,
  },
  footer: {
    width: '100%',
    alignItems: 'center',
    paddingBottom: 54,
    gap: 12,
  },
  progressTrack: {
    width: 160,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#29B6F6',
  },
  footerText: {
    color: 'rgba(148, 163, 184, 0.65)',
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
});
