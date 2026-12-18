import AsyncStorage from '@react-native-async-storage/async-storage';
import * as aesjs from 'aes-js';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

/**
 * Session storage for Supabase on iOS/Android.
 * The session is encrypted with AES-256 (fresh random key on every write). The
 * key lives in the iOS Keychain / Android Keystore (SecureStore); only the
 * ciphertext goes to AsyncStorage. This works around SecureStore's ~2 KB value
 * limit without ever storing the session in plain text.
 */
const keyName = (k: string) => `lp_k_${k.replace(/[^A-Za-z0-9._-]/g, '_')}`;
const SECURE_OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    const cipherHex = await AsyncStorage.getItem(key);
    if (!cipherHex) return null;
    const keyHex = await SecureStore.getItemAsync(keyName(key), SECURE_OPTS);
    if (!keyHex) return null;
    try {
      const ctr = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(keyHex), new aesjs.Counter(1));
      return aesjs.utils.utf8.fromBytes(ctr.decrypt(aesjs.utils.hex.toBytes(cipherHex)));
    } catch {
      return null; // corrupted -> treated as signed out
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    const keyBytes = Crypto.getRandomBytes(32);
    const ctr = new aesjs.ModeOfOperation.ctr(keyBytes, new aesjs.Counter(1));
    const cipher = ctr.encrypt(aesjs.utils.utf8.toBytes(value));
    await SecureStore.setItemAsync(keyName(key), aesjs.utils.hex.fromBytes(keyBytes), SECURE_OPTS);
    await AsyncStorage.setItem(key, aesjs.utils.hex.fromBytes(cipher));
  },
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
    await SecureStore.deleteItemAsync(keyName(key), SECURE_OPTS);
  },
};
