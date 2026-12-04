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

// Surveyor screens
import SurveyorDashboard from './src/screens/surveyor/SurveyorDashboard';
import AddAssetScreen from './src/screens/surveyor/AddAssetScreen';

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

// ─── Public Tab Navigator ───────────────────────────────
function PublicTabNavigator() {
  return (
    <PublicTab.Navigator
      screenOptions={({ route }) => ({
        ...headerOptions,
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
      <PublicTab.Screen name="Home" component={PublicHomeScreen} options={{ title: 'Home' }} />
      <PublicTab.Screen name="Scan QR" component={ScanQRScreen} options={{ title: 'Scan QR' }} />
      <PublicTab.Screen name="Map" component={SmartMapScreen} options={{ title: 'Map' }} />
      <PublicTab.Screen name="Register" component={RegisterComplaintScreen} options={{ title: 'Register' }} />
      <PublicTab.Screen name="Track" component={TrackComplaintScreen} options={{ title: 'Track' }} />
    </PublicTab.Navigator>
  );
}

// ─── Officer Navigator ──────────────────────────────────
function OfficerNavigator({ onLogout }) {
  return (
    <OfficerStack.Navigator screenOptions={headerOptions}>
      <OfficerStack.Screen name="OfficerDashboard" component={OfficerDashboard}
        options={{
          title: 'Dashboard',
          headerRight: () => (
            <Ionicons name="log-out-outline" size={22} color="#fff" style={{ marginRight: 8 }}
              onPress={() => {
                Alert.alert('Logout', 'Are you sure you want to logout?', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Logout', style: 'destructive', onPress: onLogout },
                ]);
              }}
            />
          ),
        }}
      />
      <OfficerStack.Screen name="ComplaintDetail" component={ComplaintDetailScreen} options={{ title: 'Complaint Details' }} />
      <OfficerStack.Screen name="ResolveComplaint" component={ResolveComplaintScreen} options={{ title: 'Resolve Complaint' }} />
      <OfficerStack.Screen name="SmartMap" component={SmartMapScreen} options={{ title: 'Smart Map' }} />
      <OfficerStack.Screen name="AssetInfo" component={AssetInfoScreen} options={{ title: 'Asset Details' }} />
    </OfficerStack.Navigator>
  );
}

// ─── Surveyor Navigator ─────────────────────────────────
function SurveyorNavigator({ onLogout }) {
  return (
    <SurveyorStack.Navigator screenOptions={headerOptions}>
      <SurveyorStack.Screen name="SurveyorDashboard" component={SurveyorDashboard}
        options={{
          title: 'Surveyor Dashboard',
          headerRight: () => (
            <Ionicons name="log-out-outline" size={22} color="#fff" style={{ marginRight: 8 }}
              onPress={() => {
                Alert.alert('Logout', 'Are you sure you want to logout?', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Logout', style: 'destructive', onPress: onLogout },
                ]);
              }}
            />
          ),
        }}
      />
      <SurveyorStack.Screen name="AddAsset" component={AddAssetScreen} options={{ title: 'Add New Asset' }} />
      <SurveyorStack.Screen name="ScanQR" component={ScanQRScreen} options={{ title: 'Scan QR Code' }} />
      <SurveyorStack.Screen name="AssetInfo" component={AssetInfoScreen} options={{ title: 'Asset Details' }} />
      <SurveyorStack.Screen name="SmartMap" component={SmartMapScreen} options={{ title: 'Smart Map' }} />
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
            </>
          )}

          {/* ─── Officer (FIELD_OFFICER / VERIFICATION_OFFICER / DEPARTMENT_OFFICER) ─── */}
          {isAuthenticated && ['FIELD_OFFICER', 'VERIFICATION_OFFICER', 'DEPARTMENT_OFFICER', 'DEPARTMENT_ADMIN', 'CONTROL_ROOM_OPERATOR'].includes(userRole) && (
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
          {isAuthenticated && ['SUPER_ADMIN', 'EVENT_ADMIN', 'MIS_EXECUTIVE'].includes(userRole) && (
            <RootStack.Screen name="Officer">
              {() => <OfficerNavigator onLogout={handleLogout} />}
            </RootStack.Screen>
          )}

          {/* ─── Unknown role fallback → show public ─── */}
          {isAuthenticated && !['FIELD_OFFICER', 'VERIFICATION_OFFICER', 'DEPARTMENT_OFFICER', 'DEPARTMENT_ADMIN', 'CONTROL_ROOM_OPERATOR', 'SURVEYOR', 'SUPER_ADMIN', 'EVENT_ADMIN', 'MIS_EXECUTIVE'].includes(userRole) && (
            <RootStack.Screen name="Public" component={PublicTabNavigator} />
          )}

        </RootStack.Navigator>
      </NavigationContainer>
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
