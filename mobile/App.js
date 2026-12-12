import React, { useEffect, useState, useCallback } from 'react';
import { StyleSheet, View, ActivityIndicator, Alert } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';

// Auth
import WelcomeScreen from './src/screens/auth/WelcomeScreen';
import LoginScreen from './src/screens/auth/LoginScreen';

// Officer screens
import OfficerDashboard from './src/screens/officer/OfficerDashboard';
import ComplaintDetailScreen from './src/screens/officer/ComplaintDetailScreen';
import ResolveComplaintScreen from './src/screens/officer/ResolveComplaintScreen';
import WorkStageScreen from './src/screens/officer/WorkStageScreen';

// Surveyor screens
import SurveyorDashboard from './src/screens/surveyor/SurveyorDashboard';
import AddAssetScreen from './src/screens/surveyor/AddAssetScreen';
import GISTagScreen from './src/screens/surveyor/GISTagScreen';

// Language / translation
import { LanguageProvider, useLanguage } from './src/i18n';
import { ThemeProvider } from './src/theme';
import LanguageSelector from './src/components/LanguageSelector';

// Public screens
import PublicHomeScreen from './src/screens/public/HomeScreen';
import ScanQRScreen from './src/screens/public/ScanQRScreen';
import SmartMapScreen from './src/screens/public/SmartMapScreen';
import AssetInfoScreen from './src/screens/public/AssetInfoScreen';
import RegisterComplaintScreen from './src/screens/public/RegisterComplaintScreen';
import TrackComplaintScreen from './src/screens/public/TrackComplaintScreen';

SplashScreen.preventAutoHideAsync();

const RootStack = createNativeStackNavigator();
const AuthStack = createNativeStackNavigator();
const PublicTab = createBottomTabNavigator();
const PublicStack = createNativeStackNavigator();
const OfficerStack = createNativeStackNavigator();
const SurveyorStack = createNativeStackNavigator();

// ─── Theme ──────────────────────────────────────────────
const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: '#1d4ed8',
    background: '#f8fafc',
    card: '#ffffff',
    text: '#1e293b',
    border: '#e2e8f0',
    notification: '#ef4444',
  },
};

const headerOptions = {
  headerStyle: { backgroundColor: '#1d4ed8' },
  headerTintColor: '#fff',
  headerTitleStyle: { fontWeight: 'bold' },
};

// ─── Role gating (must match shared/constants/roles.js) ───
// Officer-style navigator: complaint handling + asset view/GIS tagging
const OFFICER_ROLES = [
  'DEPARTMENT_OFFICER', 'DEPARTMENT_ADMIN', 'CONTROL_ROOM_OPERATOR', 'FIELD_STAFF',
  // legacy aliases kept for older stored sessions
  'FIELD_OFFICER', 'VERIFICATION_OFFICER',
];
// Admin-style navigator (same screens, broader data access)
const ADMIN_ROLES = ['SUPER_ADMIN', 'EVENT_ADMIN', 'MIS_EXECUTIVE'];
const ALL_STAFF_ROLES = [...OFFICER_ROLES, ...ADMIN_ROLES, 'SURVEYOR'];

// Header actions: language switcher + logout
function HeaderActions({ onLogout }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <LanguageSelector color="#fff" />
      <Ionicons name="log-out-outline" size={22} color="#fff" style={{ marginRight: 8, marginLeft: 4 }}
        onPress={() => {
          Alert.alert('Logout', 'Are you sure you want to logout?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Logout', style: 'destructive', onPress: onLogout },
          ]);
        }}
      />
    </View>
  );
}

// ─── Public Tab Navigator ───────────────────────────────
function PublicTabNavigator() {
  const { t } = useLanguage();
  return (
    <PublicTab.Navigator
      screenOptions={({ route }) => ({
        ...headerOptions,
        headerRight: () => <LanguageSelector color="#fff" />,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === 'Home') iconName = focused ? 'home' : 'home-outline';
          else if (route.name === 'Scan QR') iconName = focused ? 'qr-code' : 'qr-code-outline';
          else if (route.name === 'Map') iconName = focused ? 'map' : 'map-outline';
          else if (route.name === 'Register') iconName = focused ? 'clipboard' : 'clipboard-outline';
          else if (route.name === 'Track') iconName = focused ? 'search' : 'search-outline';
          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: '#1d4ed8',
        tabBarInactiveTintColor: '#94a3b8',
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      })}
    >
      <PublicTab.Screen name="Home" component={PublicHomeScreen} options={{ title: t('home') }} />
      <PublicTab.Screen name="Scan QR" component={ScanQRScreen} options={{ title: t('scanQR') }} />
      <PublicTab.Screen name="Map" component={SmartMapScreen} options={{ title: t('map') }} />
      <PublicTab.Screen name="Register" component={RegisterComplaintScreen} options={{ title: t('register') }} />
      <PublicTab.Screen name="Track" component={TrackComplaintScreen} options={{ title: t('track') }} />
    </PublicTab.Navigator>
  );
}

// ─── Officer Navigator ──────────────────────────────────
function OfficerNavigator({ onLogout }) {
  const { t } = useLanguage();
  return (
    <OfficerStack.Navigator screenOptions={headerOptions}>
      <OfficerStack.Screen name="OfficerDashboard" component={OfficerDashboard}
        options={{
          title: t('dashboard'),
          headerRight: () => <HeaderActions onLogout={onLogout} />,
        }}
      />
      <OfficerStack.Screen name="ComplaintDetail" component={ComplaintDetailScreen} options={{ title: 'Complaint Details' }} />
      <OfficerStack.Screen name="ResolveComplaint" component={ResolveComplaintScreen} options={{ title: 'Resolve Complaint' }} />
      <OfficerStack.Screen name="WorkStage" component={WorkStageScreen} options={{ title: 'Work Stage' }} />
      <OfficerStack.Screen name="SmartMap" component={SmartMapScreen} options={{ title: t('smartMap') }} />
      <OfficerStack.Screen name="AssetInfo" component={AssetInfoScreen} options={{ title: t('assetDetails') }} />
      <OfficerStack.Screen name="GISTag" component={GISTagScreen} options={{ title: t('gisTagAsset') }} />
      <OfficerStack.Screen name="ScanQR" component={ScanQRScreen} options={{ title: t('scanQR') }} />
      <OfficerStack.Screen name="RegisterComplaint" component={RegisterComplaintScreen} options={{ title: t('registerComplaint') }} />
    </OfficerStack.Navigator>
  );
}

// ─── Surveyor Navigator ─────────────────────────────────
function SurveyorNavigator({ onLogout }) {
  const { t } = useLanguage();
  return (
    <SurveyorStack.Navigator screenOptions={headerOptions}>
      <SurveyorStack.Screen name="SurveyorDashboard" component={SurveyorDashboard}
        options={{
          title: t('surveyorDashboard'),
          headerRight: () => <HeaderActions onLogout={onLogout} />,
        }}
      />
      <SurveyorStack.Screen name="AddAsset" component={AddAssetScreen} options={{ title: t('addAsset') }} />
      <SurveyorStack.Screen name="WorkStage" component={WorkStageScreen} options={{ title: 'Work Stage' }} />
      <SurveyorStack.Screen name="ScanQR" component={ScanQRScreen} options={{ title: t('scanQR') }} />
      <SurveyorStack.Screen name="GISTag" component={GISTagScreen} options={{ title: t('gisTagAsset') }} />
      <SurveyorStack.Screen name="AssetInfo" component={AssetInfoScreen} options={{ title: t('assetDetails') }} />
      <SurveyorStack.Screen name="RegisterComplaint" component={RegisterComplaintScreen} options={{ title: t('registerComplaint') }} />
      <SurveyorStack.Screen name="SmartMap" component={SmartMapScreen} options={{ title: t('smartMap') }} />
    </SurveyorStack.Navigator>
  );
}

// ─── Main App ───────────────────────────────────────────
export default function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [userToken, setUserToken] = useState(null);
  const [userData, setUserData] = useState(null);

  // Load stored session on app start
  const loadStoredData = useCallback(async () => {
    try {
      const token = await SecureStore.getItemAsync('userToken');
      const user = await SecureStore.getItemAsync('userData');
      if (token && user) {
        setUserToken(token);
        setUserData(JSON.parse(user));
      }
    } catch (e) {
      console.log('Error loading stored data:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStoredData();
  }, [loadStoredData]);

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  // Login handler
  const handleLogin = async (token, user) => {
    setUserToken(token);
    setUserData(user);
    await SecureStore.setItemAsync('userToken', token);
    await SecureStore.setItemAsync('userData', JSON.stringify(user));
  };

  // Logout handler — clear everything and go back to welcome
  const handleLogout = async () => {
    setUserToken(null);
    setUserData(null);
    await SecureStore.deleteItemAsync('userToken');
    await SecureStore.deleteItemAsync('userData');
  };

  // Loading splash
  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#1d4ed8" />
      </View>
    );
  }

  // Determine which navigator to show based on auth state
  const isAuthenticated = !!userToken;
  const userRole = userData?.role;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
      <LanguageProvider>
      <NavigationContainer theme={navTheme}>
        <StatusBar style="light" />
        <RootStack.Navigator screenOptions={{ headerShown: false }}>

          {/* ─── Not authenticated ─── */}
          {!isAuthenticated && (
            <>
              <RootStack.Screen name="Welcome" component={WelcomeScreen} />
              <RootStack.Screen name="Login">
                {(props) => <LoginScreen {...props} onLogin={handleLogin} />}
              </RootStack.Screen>
              {/* Public screens also accessible without login */}
              <RootStack.Screen name="Public" component={PublicTabNavigator} />
              <RootStack.Screen name="AssetInfo" component={AssetInfoScreen}
                options={{ headerShown: true, title: 'Asset Details', ...headerOptions }} />
              <RootStack.Screen name="RegisterComplaint" component={RegisterComplaintScreen}
                options={{ headerShown: true, title: 'Register Complaint', ...headerOptions }} />
            </>
          )}

          {/* ─── Officer (DEPARTMENT_OFFICER / FIELD_STAFF / CONTROL_ROOM_OPERATOR / DEPARTMENT_ADMIN) ─── */}
          {isAuthenticated && OFFICER_ROLES.includes(userRole) && (
            <RootStack.Screen name="Officer">
              {() => <OfficerNavigator onLogout={handleLogout} />}
            </RootStack.Screen>
          )}

          {/* ─── Surveyor ─── */}
          {isAuthenticated && userRole === 'SURVEYOR' && (
            <RootStack.Screen name="Surveyor">
              {() => <SurveyorNavigator onLogout={handleLogout} />}
            </RootStack.Screen>
          )}

          {/* ─── Admin/Super Admin (view as officer for now) ─── */}
          {isAuthenticated && ADMIN_ROLES.includes(userRole) && (
            <RootStack.Screen name="Officer">
              {() => <OfficerNavigator onLogout={handleLogout} />}
            </RootStack.Screen>
          )}

          {/* ─── Unknown role fallback → show public ─── */}
          {isAuthenticated && !ALL_STAFF_ROLES.includes(userRole) && (
            <RootStack.Screen name="Public" component={PublicTabNavigator} />
          )}

        </RootStack.Navigator>
      </NavigationContainer>
      </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
});
