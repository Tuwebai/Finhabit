import React, { useEffect, useState } from 'react';
import { useAuthStore } from '../store';
import { Bell, Shield, Smartphone, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Settings() {
  const { token } = useAuthStore();
  const [preferences, setPreferences] = useState({
    habit_reminders: true,
    budget_alerts: true,
    financial_summaries: true,
    summary_frequency: 'WEEKLY'
  });
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState<'subscribe' | 'unsubscribe' | null>(null);

  useEffect(() => {
    fetch('/api/notifications/preferences', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        setPreferences({
          habit_reminders: !!data.habit_reminders,
          budget_alerts: !!data.budget_alerts,
          financial_summaries: !!data.financial_summaries,
          summary_frequency: data.summary_frequency || 'WEEKLY'
        });
      });

    // Check if already subscribed
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      navigator.serviceWorker.ready.then(reg => {
        reg.pushManager.getSubscription().then(sub => {
          setIsSubscribed(!!sub);
        });
      });
    }
  }, [token]);

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
      .replace(/\-/g, '+')
      .replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  const subscribeToPush = async () => {
    setShowConfirm(null);
    setLoading(true);
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        toast.error('Tu navegador no soporta notificaciones push.');
        return;
      }

      let permission = Notification.permission;
      if (permission === 'default') {
        try {
          permission = await Notification.requestPermission();
        } catch (e: any) {
          toast.error('Error al solicitar permiso. Asegúrate de no estar en modo incógnito.');
          return;
        }
      }

      if (permission !== 'granted') {
        toast.error('Permiso denegado. Cambia la configuración de tu navegador.');
        return;
      }

      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;

      const response = await fetch('/api/notifications/vapid-public-key');
      const vapidPublicKey = await response.text();
      const convertedVapidKey = urlBase64ToUint8Array(vapidPublicKey);

      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedVapidKey
      });

      await fetch('/api/notifications/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(subscription)
      });

      setIsSubscribed(true);
      toast.success('Notificaciones activadas correctamente.');
    } catch (error: any) {
      console.error('Error subscribing to push notifications:', error);
      toast.error('Error al activar notificaciones: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const unsubscribeFromPush = async () => {
    setShowConfirm(null);
    setLoading(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.getSubscription();
      
      if (subscription) {
        await fetch('/api/notifications/unsubscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ endpoint: subscription.endpoint })
        });
        
        await subscription.unsubscribe();
        setIsSubscribed(false);
        toast.success('Notificaciones desactivadas.');
      }
    } catch (error: any) {
      console.error('Error unsubscribing:', error);
      toast.error('Error al desactivar notificaciones: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const savePreferences = async () => {
    setSaving(true);
    try {
      await fetch('/api/notifications/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(preferences)
      });
      toast.success('Preferencias guardadas correctamente.');
    } catch (error) {
      toast.error('Error al guardar preferencias.');
    } finally {
      setSaving(false);
    }
  };

  const testNotification = async () => {
    await fetch('/api/notifications/test', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
  };

  return (
    <div className="space-y-8 max-w-3xl relative">
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-xl font-semibold text-zinc-100 mb-2">
              {showConfirm === 'subscribe' ? 'Enable Notifications?' : 'Disable Notifications?'}
            </h3>
            <p className="text-zinc-400 mb-6">
              {showConfirm === 'subscribe' 
                ? 'You will receive alerts for your budgets, habits, and financial summaries directly on this device.'
                : 'You will no longer receive push notifications on this device. You can re-enable them at any time.'}
            </p>
            <div className="flex justify-end gap-3">
              <button 
                onClick={() => setShowConfirm(null)}
                className="px-4 py-2 rounded-xl text-zinc-400 hover:text-zinc-100 transition-colors font-medium"
              >
                Cancel
              </button>
              <button 
                onClick={showConfirm === 'subscribe' ? subscribeToPush : unsubscribeFromPush}
                className={`px-4 py-2 rounded-xl font-semibold transition-colors ${
                  showConfirm === 'subscribe' 
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950' 
                    : 'bg-red-500 hover:bg-red-400 text-white'
                }`}
              >
                {showConfirm === 'subscribe' ? 'Yes, Enable' : 'Yes, Disable'}
              </button>
            </div>
          </div>
        </div>
      )}

      <header>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-50">Settings</h1>
        <p className="text-zinc-400 mt-2">Manage your account preferences and notifications.</p>
      </header>

      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-4 mb-6">
          <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl">
            <Bell className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-zinc-100">Push Notifications</h2>
            <p className="text-sm text-zinc-400">Receive alerts on your device.</p>
          </div>
        </div>

        <div className="space-y-6">
          {!isSubscribed ? (
            <div className="p-4 bg-zinc-800/50 rounded-xl border border-zinc-700 flex items-center justify-between">
              <div>
                <p className="font-medium text-zinc-200">Enable Push Notifications</p>
                <p className="text-sm text-zinc-400">Get real-time updates for your finances and habits.</p>
              </div>
              <button 
                onClick={() => setShowConfirm('subscribe')}
                disabled={loading}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
                Enable
              </button>
            </div>
          ) : (
            <div className="p-4 bg-emerald-500/10 rounded-xl border border-emerald-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="font-medium text-emerald-400">Push Notifications Enabled</p>
                <p className="text-sm text-zinc-400">Your device is registered to receive alerts.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button 
                  onClick={async () => {
                    try {
                      await fetch('/api/notifications/trigger-reminders', {
                        method: 'POST',
                        headers: { Authorization: `Bearer ${token}` }
                      });
                      toast.success('Notificación de hábitos enviada. Revisa tu dispositivo.');
                    } catch (e) {
                      toast.error('Error al enviar la notificación.');
                    }
                  }}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium text-sm rounded-lg transition-colors"
                >
                  Probar Hábitos
                </button>
                <button 
                  onClick={async () => {
                    try {
                      await fetch('/api/notifications/trigger-summary', {
                        method: 'POST',
                        headers: { Authorization: `Bearer ${token}` }
                      });
                      toast.success('Notificación de resumen enviada. Revisa tu dispositivo.');
                    } catch (e) {
                      toast.error('Error al enviar la notificación.');
                    }
                  }}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium text-sm rounded-lg transition-colors"
                >
                  Probar Resumen
                </button>
                <button 
                  onClick={async () => {
                    try {
                      await testNotification();
                      toast.success('Notificación de prueba enviada. Revisa tu dispositivo.');
                    } catch (e) {
                      toast.error('Error al enviar la notificación.');
                    }
                  }}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium text-sm rounded-lg transition-colors"
                >
                  Probar Conexión
                </button>
                <button 
                  onClick={() => setShowConfirm('unsubscribe')}
                  disabled={loading}
                  className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-500 font-medium text-sm rounded-lg transition-colors disabled:opacity-50"
                >
                  Desactivar
                </button>
              </div>
            </div>
          )}

          <div className="space-y-4 pt-4 border-t border-zinc-800">
            <h3 className="font-medium text-zinc-200">Notification Preferences</h3>
            
            <label className="flex items-center justify-between p-3 hover:bg-zinc-800/30 rounded-lg cursor-pointer transition-colors">
              <div>
                <p className="text-zinc-200 font-medium">Budget Alerts</p>
                <p className="text-sm text-zinc-500">Get notified at 70%, 90%, and 100% of your budget.</p>
              </div>
              <input 
                type="checkbox" 
                checked={preferences.budget_alerts}
                onChange={(e) => setPreferences({...preferences, budget_alerts: e.target.checked})}
                className="w-5 h-5 rounded border-zinc-700 text-emerald-500 focus:ring-emerald-500/50 bg-zinc-950"
              />
            </label>

            <label className="flex items-center justify-between p-3 hover:bg-zinc-800/30 rounded-lg cursor-pointer transition-colors">
              <div>
                <p className="text-zinc-200 font-medium">Habit Reminders</p>
                <p className="text-sm text-zinc-500">Daily reminders to complete your atomic habits.</p>
              </div>
              <input 
                type="checkbox" 
                checked={preferences.habit_reminders}
                onChange={(e) => setPreferences({...preferences, habit_reminders: e.target.checked})}
                className="w-5 h-5 rounded border-zinc-700 text-emerald-500 focus:ring-emerald-500/50 bg-zinc-950"
              />
            </label>

            <label className="flex items-center justify-between p-3 hover:bg-zinc-800/30 rounded-lg cursor-pointer transition-colors">
              <div>
                <p className="text-zinc-200 font-medium">Financial Summaries</p>
                <p className="text-sm text-zinc-500">Receive periodic reports of your financial health.</p>
              </div>
              <input 
                type="checkbox" 
                checked={preferences.financial_summaries}
                onChange={(e) => setPreferences({...preferences, financial_summaries: e.target.checked})}
                className="w-5 h-5 rounded border-zinc-700 text-emerald-500 focus:ring-emerald-500/50 bg-zinc-950"
              />
            </label>

            {preferences.financial_summaries && (
              <div className="pl-3 pr-3 pb-3">
                <label className="block text-sm font-medium text-zinc-400 mb-1">Summary Frequency</label>
                <select 
                  value={preferences.summary_frequency}
                  onChange={(e) => setPreferences({...preferences, summary_frequency: e.target.value})}
                  className="w-full max-w-xs bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-zinc-100 focus:ring-2 focus:ring-emerald-500/50"
                >
                  <option value="WEEKLY">Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-4">
            <button 
              onClick={savePreferences}
              disabled={saving}
              className="px-6 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold rounded-xl transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
              Save Preferences
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
