import React, { useState, useEffect } from 'react';
import { 
  Search, ChevronRight, User, Bell, Lock, HelpCircle, Info, 
  ArrowLeft, Check, Save, Camera, Mail, Eye, EyeOff, ShieldCheck, Shield, RefreshCw, Clock,
  Upload, Trash2, AlertCircle, Loader2
} from 'lucide-react';

const MOCK_AVATARS = [
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=120',
  'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&q=80&w=120',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&q=80&w=120'
];

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];

function resizeAvatarFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !ALLOWED_IMAGE_TYPES.includes(file.type)) {
      reject(new Error('Please select a PNG, JPG, WEBP, or GIF image.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Image must be smaller than 10MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = (event) => {
      const dataUrl = event.target?.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Invalid image file contents.'));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        if (file.size <= 500 * 1024) {
          resolve(dataUrl);
        } else {
          reject(new Error('Unable to process this image. Please choose another PNG or JPG file.'));
        }
      };
      img.onload = () => {
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width || maxSide, img.height || maxSide));
        const width = Math.max(1, Math.round((img.width || maxSide) * scale));
        const height = Math.max(1, Math.round((img.height || maxSide) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const compressed = outputType === 'image/png'
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.86);
        resolve(compressed.length > 1500000 ? canvas.toDataURL('image/jpeg', 0.8) : compressed);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function SettingsView({ activeUser, setActiveUser, onUpdateSession }) {
  // Navigation stack state
  const [currentView, setCurrentView] = useState('main');
  const [searchQuery, setSearchQuery] = useState('');

  // Saving states & Hide/Show Toggles
  const [isSaving, setIsSaving] = useState(false);
  const [showStatus, setShowStatus] = useState('');
  const [showOldPass, setShowOldPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showAvatarSelector, setShowAvatarSelector] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [usernameInput, setUsernameInput] = useState(activeUser?.userId || '');
  const [isUpdatingUsername, setIsUpdatingUsername] = useState(false);

  // Two-Factor Authentication State
  const [mfaEnabled, setMfaEnabled] = useState(!!activeUser?.mfaEnabled);
  const [isTogglingMfa, setIsTogglingMfa] = useState(false);

  useEffect(() => {
    if (activeUser) {
      setUsernameInput(activeUser.userId || '');
      setMfaEnabled(!!activeUser.mfaEnabled);
      setProfileForm(prev => ({
        ...prev,
        name: activeUser.name || prev.name,
        email: activeUser.email || prev.email,
        avatar: activeUser.avatar || ''
      }));
    }
  }, [activeUser]);

  const handleToggleMfa = async (newValue) => {
    setIsTogglingMfa(true);
    setShowStatus('');
    try {
      const token = sessionStorage.getItem('careerpath_token');
      const response = await fetch('/api/toggle-mfa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ enabled: newValue })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to update MFA settings.');
      }
      setMfaEnabled(data.mfaEnabled);
      if (activeUser && setActiveUser) {
        const updated = { ...activeUser, mfaEnabled: data.mfaEnabled };
        setActiveUser(updated);
        sessionStorage.setItem('careerpath_user', JSON.stringify(updated));
      }
      setShowStatus(data.message || 'Two-Factor Authentication updated successfully.');
    } catch (err) {
      setShowStatus('Error: ' + err.message);
    } finally {
      setIsTogglingMfa(false);
    }
  };

  // Inactivity Auto-Logout Timer State (defaults to 20 minutes)
  const [inactivityTimeout, setInactivityTimeout] = useState(() => localStorage.getItem('careerpath_inactivity_timeout') || '20');

  const handleInactivityTimeoutChange = (val) => {
    setInactivityTimeout(val);
    localStorage.setItem('careerpath_inactivity_timeout', val);
    window.dispatchEvent(new Event('careerpath_timeout_changed'));
    setShowStatus(val === 'none' ? 'Inactivity auto-logout disabled.' : `Auto-logout set to ${val} minutes of inactivity.`);
    setTimeout(() => setShowStatus(''), 4500);
  };

  // Help & Support Ticket State
  const [supportTicket, setSupportTicket] = useState({ subject: '', message: '' });

  // Initial State Load synced from activeUser so accounts never share stale avatars
  const [profileForm, setProfileForm] = useState(() => {
    return {
      name: activeUser?.name || '',
      email: activeUser?.email || '',
      phone: localStorage.getItem('careerpath_phone') || '+63 912 345 6789',
      timezone: 'Asia/Manila (GMT+8)',
      avatar: activeUser?.avatar || '',
      fontSize: localStorage.getItem('careerpath_font_size') || 'Normal'
    };
  });

  const [passwordForm, setPasswordForm] = useState(() => {
    return {
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
      securityQuestion: localStorage.getItem('careerpath_security_question') || 'school',
      securityAnswer: localStorage.getItem('careerpath_security_answer') || ''
    };
  });

  const [notifyPrefs, setNotifyPrefs] = useState(() => {
    return {
      emailAlerts: localStorage.getItem('careerpath_notify_email') !== 'false',
      jobVacancies: localStorage.getItem('careerpath_notify_jobs') !== 'false',
      surveyInvites: localStorage.getItem('careerpath_notify_surveys') !== 'false',
      digestFrequency: localStorage.getItem('careerpath_notify_digest') || 'Daily'
    };
  });

  // Check if dark mode is active in localStorage
  const isSystemDark = localStorage.getItem('careerpath_dark_mode') === 'true';

  // Apply Font Size Scaling on mount and updates
  useEffect(() => {
    const size = profileForm.fontSize;
    localStorage.setItem('careerpath_font_size', size);
    
    if (size === 'Small') {
      document.documentElement.style.fontSize = '14px';
    } else if (size === 'Large') {
      document.documentElement.style.fontSize = '18px';
    } else if (size === 'Extra Large') {
      document.documentElement.style.fontSize = '20px';
    } else {
      document.documentElement.style.fontSize = '16px'; // Normal
    }
  }, [profileForm.fontSize]);

  // Password strength calculator
  const getPasswordStrength = (pass) => {
    if (!pass) return { score: 0, label: 'None', color: 'bg-slate-200' };
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;
    
    if (score <= 1) return { score, label: 'Weak', color: 'bg-rose-500' };
    if (score === 2) return { score, label: 'Fair', color: 'bg-amber-500' };
    if (score === 3) return { score, label: 'Good', color: 'bg-sky-500' };
    return { score, label: 'Strong', color: 'bg-emerald-500' };
  };
  const strength = getPasswordStrength(passwordForm.newPassword);

  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProfileError('');
    setIsProcessingPhoto(true);
    try {
      const processedAvatar = await resizeAvatarFile(file);
      setProfileForm(prev => ({ ...prev, avatar: processedAvatar }));
      setShowAvatarSelector(false);
    } catch (err) {
      setProfileError(err.message || 'Failed to load image.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  // Submit Operations
  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileError('');
    setIsSaving(true);

    localStorage.setItem('careerpath_phone', profileForm.phone);
    localStorage.setItem('careerpath_font_size', profileForm.fontSize);
    localStorage.removeItem('careerpath_name');
    localStorage.removeItem('careerpath_email');
    localStorage.removeItem('careerpath_avatar');

    try {
      const token = sessionStorage.getItem('careerpath_token');
      const response = await fetch('/api/update-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          name: profileForm.name.trim(),
          email: profileForm.email.trim(),
          avatar: profileForm.avatar ? profileForm.avatar.trim() : null
        })
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.error || `Failed to update profile (status ${response.status}).`);
      }

      if (onUpdateSession) {
        onUpdateSession(result.user, result.token);
      } else if (setActiveUser && result.user) {
        setActiveUser(result.user);
        sessionStorage.setItem('careerpath_user', JSON.stringify(result.user));
        if (result.token) {
          sessionStorage.setItem('careerpath_token', result.token);
        }
      }

      setShowStatus(result.message || 'Profile details and photo updated successfully!');
      setTimeout(() => setShowStatus(''), 4500);
      setCurrentView('main');
    } catch (err) {
      setProfileError(err.message || 'Failed to save profile changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateUsername = async (e) => {
    e?.preventDefault();
    if (!usernameInput || !usernameInput.trim()) {
      alert("Username cannot be empty.");
      return;
    }
    if (usernameInput.trim() === activeUser.userId) {
      return;
    }

    setIsUpdatingUsername(true);
    try {
      const token = sessionStorage.getItem('careerpath_token');
      const response = await fetch('/api/update-username', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          newUsername: usernameInput.trim(),
          activeUserId: activeUser.id
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      if (result.success) {
        if (onUpdateSession) {
          onUpdateSession(result.user, result.token);
        } else if (setActiveUser) {
          setActiveUser(result.user);
          sessionStorage.setItem('careerpath_user', JSON.stringify(result.user));
          if (result.token) {
            sessionStorage.setItem('careerpath_token', result.token);
          }
        }
        setShowStatus(result.message || 'Username updated successfully!');
        setTimeout(() => setShowStatus(''), 4500);
      }
    } catch (err) {
      console.error(err);
      alert(err.message || 'Failed to update username.');
    } finally {
      setIsUpdatingUsername(false);
    }
  };

  const handleSecuritySubmit = (e) => {
    e.preventDefault();
    if (passwordForm.newPassword && passwordForm.newPassword !== passwordForm.confirmPassword) {
      alert("New password and confirm password fields do not match!");
      return;
    }
    setIsSaving(true);
    
    localStorage.setItem('careerpath_security_question', passwordForm.securityQuestion);
    localStorage.setItem('careerpath_security_answer', passwordForm.securityAnswer);

    setTimeout(() => {
      setIsSaving(false);
      setShowStatus('Security password and recovery question updated!');
      setPasswordForm(prev => ({ ...prev, oldPassword: '', newPassword: '', confirmPassword: '' }));
      setTimeout(() => setShowStatus(''), 4500);
      setCurrentView('main');
    }, 1000);
  };

  const handleNotificationsSubmit = (e) => {
    e.preventDefault();
    setIsSaving(true);

    localStorage.setItem('careerpath_notify_email', notifyPrefs.emailAlerts ? 'true' : 'false');
    localStorage.setItem('careerpath_notify_jobs', notifyPrefs.jobVacancies ? 'true' : 'false');
    localStorage.setItem('careerpath_notify_surveys', notifyPrefs.surveyInvites ? 'true' : 'false');
    localStorage.setItem('careerpath_notify_digest', notifyPrefs.digestFrequency);

    setTimeout(() => {
      setIsSaving(false);
      setShowStatus('Notifications rules saved successfully!');
      setTimeout(() => setShowStatus(''), 4500);
      setCurrentView('main');
    }, 1000);
  };

  const handleSupportSubmit = (e) => {
    e.preventDefault();
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      setShowStatus('Support ticket queued successfully.');
      setSupportTicket({ subject: '', message: '' });
      setTimeout(() => setShowStatus(''), 4500);
      setCurrentView('main');
    }, 1000);
  };

  const handleResetDefaults = () => {
    if (confirm("Are you sure you want to reset all settings to defaults? This will clear all local customizations.")) {
      localStorage.removeItem('careerpath_dark_mode');
      localStorage.removeItem('careerpath_font_size');
      localStorage.removeItem('careerpath_name');
      localStorage.removeItem('careerpath_email');
      localStorage.removeItem('careerpath_phone');
      localStorage.removeItem('careerpath_avatar');
      localStorage.removeItem('careerpath_compact_sidebar');
      localStorage.removeItem('careerpath_color_accent');
      localStorage.removeItem('careerpath_inactivity_timeout');
      document.documentElement.classList.remove('dark');
      window.location.reload();
    }
  };

  // Search filter list definitions (Appearance removed)
  const menuItems = [
    { id: 'account', label: 'Account', icon: <User className="w-5 h-5 text-slate-500" />, keywords: 'profile name email avatar phone contact font size' },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-5 h-5 text-slate-500" />, keywords: 'alerts email job surveys digests push messages' },
    { id: 'security', label: 'Privacy & Security', icon: <Lock className="w-5 h-5 text-slate-500" />, keywords: 'password lock settings questions delete recovery safety reset defaults inactivity timeout logout session idle' },
    { id: 'help', label: 'Help and Support', icon: <HelpCircle className="w-5 h-5 text-slate-500" />, keywords: 'tickets admin support contact website issues bugs help' },
    { id: 'about', label: 'About', icon: <Info className="w-5 h-5 text-slate-500" />, keywords: 'version copyright information build tracer details developer' }
  ];

  const filteredMenuItems = menuItems.filter(item => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return item.label.toLowerCase().includes(q) || item.keywords.includes(q);
  });

  // Base inline styles to guarantee white background in light mode
  const containerStyle = {
    backgroundColor: isSystemDark ? '#1e293b' : '#ffffff',
    borderColor: isSystemDark ? '#334155' : '#f1f5f9',
    color: isSystemDark ? '#f1f5f9' : '#1e293b'
  };

  return (
    <div className="max-w-2xl mx-auto font-sans text-slate-800 transition-colors duration-300">
      
      {/* Toast Alert Indicator */}
      {showStatus && (
        <div role="alert" className="mb-4 p-4 bg-emerald-50 text-emerald-950 border border-emerald-250 rounded-2xl text-xs font-bold flex items-center gap-3 shadow-xs animate-fade-in z-20">
          <span className="p-1 bg-[#1e4620] text-emerald-50 rounded-full"><Check className="w-4 h-4 text-emerald-550" /></span>
          <div>
            <p className="font-extrabold text-emerald-900">Success</p>
            <p className="text-[11px] font-semibold text-emerald-800 mt-0.5">{showStatus}</p>
          </div>
        </div>
      )}

      {/* Main Settings List View */}
      {currentView === 'main' && (
        <div 
          className="rounded-3xl border shadow-md overflow-hidden transition-colors duration-300"
          style={containerStyle}
        >
          {/* Header Title block */}
          <div 
            className="p-6 text-center border-b relative"
            style={{ borderColor: isSystemDark ? '#334155' : '#f1f5f9' }}
          >
            <h2 className="text-lg font-extrabold tracking-tight">Settings</h2>
          </div>

          {/* Settings Search bar */}
          <div 
            className="p-4 border-b"
            style={{ 
              backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
              borderColor: isSystemDark ? '#334155' : '#f1f5f9' 
            }}
          >
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Search className="w-4 h-4 text-slate-400" />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for a setting..."
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs font-bold focus:ring-1 focus:ring-slate-900 focus:border-slate-350 text-slate-800 transition dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                style={{ 
                  backgroundColor: isSystemDark ? '#1e293b' : '#ffffff',
                  borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                  color: isSystemDark ? '#f1f5f9' : '#1e293b'
                }}
              />
            </div>
          </div>

          {/* List items block */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredMenuItems.length === 0 ? (
              <div className="p-8 text-center text-slate-400 font-bold text-xs">
                No matching settings found.
              </div>
            ) : (
              filteredMenuItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCurrentView(item.id)}
                  className="w-full flex items-center justify-between p-4.5 hover:bg-slate-50/70 transition cursor-pointer select-none text-left dark:hover:bg-slate-800/40"
                  style={{ color: isSystemDark ? '#e2e8f0' : '#334155' }}
                >
                  <div className="flex items-center gap-3.5">
                    <span 
                      className="p-2 rounded-xl"
                      style={{ backgroundColor: isSystemDark ? '#334155' : '#f1f5f9' }}
                    >
                      {item.icon}
                    </span>
                    <span className="text-xs font-extrabold tracking-wide">{item.label}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-350" />
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* VIEW: Account details */}
      {currentView === 'account' && (
        <form 
          onSubmit={handleProfileSubmit} 
          className="rounded-3xl border shadow-md overflow-hidden transition-colors duration-300"
          style={containerStyle}
        >
          <div 
            className="p-5 border-b flex items-center gap-3"
            style={{ borderColor: isSystemDark ? '#334155' : '#f1f5f9' }}
          >
            <button type="button" onClick={() => setCurrentView('main')} className="p-1 hover:bg-slate-100 rounded-lg text-slate-550 transition cursor-pointer dark:hover:bg-slate-800">
              <ArrowLeft className="w-5 h-5" style={{ color: isSystemDark ? '#ffffff' : '#000000' }} />
            </button>
            <h3 className="text-sm font-extrabold">Account</h3>
          </div>

          <div className="p-6 space-y-5">
            {profileError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{profileError}</span>
              </div>
            )}

            {/* Avatar block */}
            <div className="text-center space-y-3 relative">
              <input
                id="settings-avatar-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={handleAvatarFileChange}
              />

              <div className="relative w-24 h-24 mx-auto">
                {profileForm.avatar ? (
                  <img
                    src={profileForm.avatar}
                    alt="Profile avatar"
                    onError={() => setProfileForm(prev => ({ ...prev, avatar: '' }))}
                    className="w-24 h-24 rounded-full object-cover border-2 border-slate-200 shadow-xs dark:border-slate-700"
                  />
                ) : (
                  <div className="w-24 h-24 bg-[#7c191e] rounded-full flex items-center justify-center font-extrabold text-2xl text-white shadow-sm border-2 border-amber-400/60 uppercase">
                    {(profileForm.name || activeUser?.name || 'U').charAt(0)}
                  </div>
                )}
                <label
                  htmlFor="settings-avatar-upload"
                  title="Upload profile photo"
                  className="absolute bottom-0 right-0 p-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-full border-2 border-white shadow-sm cursor-pointer transition dark:border-slate-900"
                >
                  {isProcessingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <label
                  htmlFor="settings-avatar-upload"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7c191e] hover:bg-[#7c191e]/90 text-white text-[11px] font-bold cursor-pointer transition shadow-3xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {isProcessingPhoto ? 'Processing...' : 'Upload Photo'}
                </label>
                <button
                  type="button"
                  onClick={() => setShowAvatarSelector(!showAvatarSelector)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer transition dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Preset Avatars
                </button>
                {profileForm.avatar && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileForm(prev => ({ ...prev, avatar: '' }));
                      setShowAvatarSelector(false);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>

              <p className="text-[10px] text-slate-400">
                Supports PNG, JPG, WEBP, or GIF. Click <strong>Save Changes</strong> below to store your photo to your account.
              </p>

              {showAvatarSelector && (
                <div 
                  className="mx-auto w-full max-w-xs rounded-2xl shadow-xl border p-3 space-y-2.5 z-10 animate-fade-in text-left"
                  style={{ 
                    backgroundColor: isSystemDark ? '#1e293b' : '#ffffff',
                    borderColor: isSystemDark ? '#334155' : '#e2e8f0'
                  }}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Quick Preset Avatars
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {MOCK_AVATARS.map((av, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setProfileForm(prev => ({ ...prev, avatar: av }));
                          setShowAvatarSelector(false);
                        }}
                        className="border rounded-xl overflow-hidden hover:border-[#7c191e] transition cursor-pointer focus:outline-none"
                        style={{ borderColor: isSystemDark ? '#334155' : '#f1f5f9' }}
                      >
                        <img src={av} alt={`Preset avatar ${idx + 1}`} className="w-full h-12 object-cover" />
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1 pt-1">
                    <label className="text-[10px] font-bold text-slate-400 block">Or paste image URL</label>
                    <input
                      type="url"
                      placeholder="https://example.com/photo.jpg"
                      value={profileForm.avatar && profileForm.avatar.startsWith('http') ? profileForm.avatar : ''}
                      onChange={(e) => setProfileForm(prev => ({ ...prev, avatar: e.target.value }))}
                      className="w-full border rounded-lg px-2.5 py-1.5 text-[11px] font-mono"
                      style={{ 
                        backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                        borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                        color: isSystemDark ? '#f1f5f9' : '#1e293b'
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Inputs list */}
            <div className="space-y-4 text-xs font-semibold">
              <div className="space-y-1">
                <label className="text-slate-400 block font-bold">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({...profileForm, name: e.target.value})}
                  className="w-full border rounded-xl p-2.5 font-bold transition"
                  style={{ 
                    backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                    borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                    color: isSystemDark ? '#f1f5f9' : '#1e293b'
                  }}
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold">Email Address</label>
                <input
                  type="email"
                  required
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({...profileForm, email: e.target.value})}
                  className="w-full border rounded-xl p-2.5 font-bold transition"
                  style={{ 
                    backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                    borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                    color: isSystemDark ? '#f1f5f9' : '#1e293b'
                  }}
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold">Username</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    className="flex-1 border rounded-xl p-2.5 font-bold transition focus:ring-1 focus:ring-slate-900"
                    style={{ 
                      backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                      borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                      color: isSystemDark ? '#f1f5f9' : '#1e293b'
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleUpdateUsername}
                    disabled={isUpdatingUsername || usernameInput.trim() === (activeUser?.userId || '')}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-900 disabled:bg-slate-300 disabled:cursor-not-allowed disabled:dark:bg-slate-800 text-white text-xs font-bold rounded-xl transition cursor-pointer dark:bg-slate-700 dark:hover:bg-slate-600 shrink-0"
                  >
                    {isUpdatingUsername ? 'Saving...' : 'Update'}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed block mt-1">
                  You can change your username once a month.
                  {activeUser?.lastUsernameChange && (
                    <span className="block text-amber-600 dark:text-amber-400 font-extrabold mt-0.5">
                      Last updated: {new Date(activeUser.lastUsernameChange).toLocaleString()}
                    </span>
                  )}
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold">Phone Number</label>
                <input
                  type="text"
                  required
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({...profileForm, phone: e.target.value})}
                  className="w-full border rounded-xl p-2.5 font-bold transition"
                  style={{ 
                    backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                    borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                    color: isSystemDark ? '#f1f5f9' : '#1e293b'
                  }}
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold">Text Scaling / Font Size</label>
                <select
                  value={profileForm.fontSize}
                  onChange={(e) => setProfileForm({...profileForm, fontSize: e.target.value})}
                  className="w-full border rounded-xl p-2.5 font-bold"
                  style={{ 
                    backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                    borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                    color: isSystemDark ? '#f1f5f9' : '#1e293b'
                  }}
                >
                  <option value="Small">Small (Compact)</option>
                  <option value="Normal">Normal (Default)</option>
                  <option value="Large">Large</option>
                  <option value="Extra Large">Extra Large (High Visibility)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block font-bold">System Role</label>
                <input
                  type="text"
                  disabled
                  value={activeUser?.role || 'Guest'}
                  className="w-full border rounded-xl p-2.5 font-bold cursor-not-allowed select-none"
                  style={{ 
                    backgroundColor: isSystemDark ? '#111827' : '#e2e8f0',
                    borderColor: isSystemDark ? '#334155' : '#cbd5e1',
                    color: isSystemDark ? '#94a3b8' : '#64748b'
                  }}
                />
              </div>
            </div>
          </div>

          <div 
            className="p-4 border-t flex justify-end"
            style={{ 
              backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
              borderColor: isSystemDark ? '#334155' : '#f1f5f9' 
            }}
          >
            <button
              type="submit"
              disabled={isSaving || isProcessingPhoto}
              className="px-5 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5 dark:bg-slate-700 dark:hover:bg-slate-600"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* VIEW: Notifications */}
      {currentView === 'notifications' && (
        <form 
          onSubmit={handleNotificationsSubmit} 
          className="rounded-3xl border shadow-md overflow-hidden transition-colors duration-300"
          style={containerStyle}
        >
          <div 
            className="p-5 border-b flex items-center gap-3"
            style={{ borderColor: isSystemDark ? '#334155' : '#f1f5f9' }}
          >
            <button type="button" onClick={() => setCurrentView('main')} className="p-1 hover:bg-slate-100 rounded-lg text-slate-550 transition cursor-pointer dark:hover:bg-slate-800">
              <ArrowLeft className="w-5 h-5" style={{ color: isSystemDark ? '#ffffff' : '#000000' }} />
            </button>
            <h3 className="text-sm font-extrabold">Notifications</h3>
          </div>

          <div className="p-6 space-y-4">
            <div className="space-y-3.5 text-xs font-semibold">
              
              <div 
                className="flex items-center justify-between p-4 rounded-2xl border"
                style={{ 
                  backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                  borderColor: isSystemDark ? '#334155' : '#f1f5f9' 
                }}
              >
                <div className="max-w-[80%]">
                  <span className="block font-bold">Email Alerts</span>
                  <span className="text-[10px] text-slate-400 leading-relaxed block mt-0.5">Receive immediate SMTP emails regarding credential assignments or announcements.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotifyPrefs({ ...notifyPrefs, emailAlerts: !notifyPrefs.emailAlerts })}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors duration-300 ${
                    notifyPrefs.emailAlerts ? 'bg-[#1e4620]' : 'bg-slate-355'
                  }`}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${
                    notifyPrefs.emailAlerts ? 'translate-x-5' : 'translate-x-0'
                  }`} />
                </button>
              </div>

              <div 
                className="flex items-center justify-between p-4 rounded-2xl border"
                style={{ 
                  backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                  borderColor: isSystemDark ? '#334155' : '#f1f5f9' 
                }}
              >
                <div className="max-w-[80%]">
                  <span className="block font-bold">Job Matching Updates</span>
                  <span className="text-[10px] text-slate-400 leading-relaxed block mt-0.5">Get notified instantly when partner employers post vacancies matching your core skills.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotifyPrefs({ ...notifyPrefs, jobVacancies: !notifyPrefs.jobVacancies })}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors duration-300 ${
                    notifyPrefs.jobVacancies ? 'bg-[#1e4620]' : 'bg-slate-355'
                  }`}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${
                    notifyPrefs.jobVacancies ? 'translate-x-5' : 'translate-x-0'
                  }`} />
                </button>
              </div>

              <div 
                className="flex items-center justify-between p-4 rounded-2xl border"
                style={{ 
                  backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                  borderColor: isSystemDark ? '#334155' : '#f1f5f9' 
                }}
              >
                <div className="max-w-[80%]">
                  <span className="block font-bold">Tracer Surveys</span>
                  <span className="text-[10px] text-slate-400 leading-relaxed block mt-0.5">Receive alert cues when new tracer studies or feedback surveys are deployed.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotifyPrefs({ ...notifyPrefs, surveyInvites: !notifyPrefs.surveyInvites })}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors duration-300 ${
                    notifyPrefs.surveyInvites ? 'bg-[#1e4620]' : 'bg-slate-355'
                  }`}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${
                    notifyPrefs.surveyInvites ? 'translate-x-5' : 'translate-x-0'
                  }`} />
                </button>
              </div>

              <div 
                className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ 
                  backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                  borderColor: isSystemDark ? '#334155' : '#f1f5f9' 
                }}
              >
                <div>
                  <span className="block font-bold">Digest Summary Schedule</span>
                  <span className="text-[10px] text-slate-400 leading-relaxed block mt-0.5">Choose how often notifications are compiled and sent.</span>
                </div>
                <select
                  value={notifyPrefs.digestFrequency}
                  onChange={(e) => setNotifyPrefs({...notifyPrefs, digestFrequency: e.target.value})}
                  className="bg-white border border-slate-200 rounded-xl p-2 font-bold text-slate-700 text-xs focus:ring-1 focus:ring-slate-900 cursor-pointer dark:bg-slate-800 dark:border-slate-700 dark:text-white"
                  style={{ 
                    backgroundColor: isSystemDark ? '#1e293b' : '#ffffff',
                    borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                    color: isSystemDark ? '#f1f5f9' : '#1e293b'
                  }}
                >
                  <option value="Instant">Instant</option>
                  <option value="Daily">Daily Summary</option>
                  <option value="Weekly">Weekly Summary</option>
                  <option value="Never">Unsubscribe</option>
                </select>
              </div>

            </div>
          </div>

          <div 
            className="p-4 border-t flex justify-end"
            style={{ 
              backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
              borderColor: isSystemDark ? '#334155' : '#f1f5f9' 
            }}
          >
            <button type="submit" className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5 dark:bg-slate-700 dark:hover:bg-slate-600">
              <Save className="w-3.5 h-3.5" /> Save Alerts
            </button>
          </div>
        </form>
      )}

      {/* VIEW: Privacy & Security */}
      {currentView === 'security' && (
        <form 
          onSubmit={handleSecuritySubmit} 
          className="rounded-3xl border shadow-md overflow-hidden transition-colors duration-300"
          style={containerStyle}
        >
          <div 
            className="p-5 border-b flex items-center gap-3"
            style={{ borderColor: isSystemDark ? '#334155' : '#f1f5f9' }}
          >
            <button type="button" onClick={() => setCurrentView('main')} className="p-1 hover:bg-slate-100 rounded-lg text-slate-550 transition cursor-pointer dark:hover:bg-slate-800">
              <ArrowLeft className="w-5 h-5" style={{ color: isSystemDark ? '#ffffff' : '#000000' }} />
            </button>
            <h3 className="text-sm font-extrabold">Privacy &amp; Security</h3>
          </div>

          <div className="p-6 space-y-6">
            
            {/* Two-Factor Authentication (Email OTP) Config Card */}
            <div className="p-5 border border-slate-200 bg-slate-50/70 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 select-none shadow-xs dark:bg-slate-800/60 dark:border-slate-700">
              <div className="flex items-start gap-4 flex-1 min-w-0">
                <div className={`p-3 rounded-xl shrink-0 mt-0.5 ${
                  mfaEnabled 
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800' 
                    : 'bg-slate-200 text-slate-700 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}>
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      Two-Factor Authentication (2FA)
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0 ${
                      mfaEnabled 
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800' 
                        : 'bg-slate-200 text-slate-800 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                    }`}>
                      {mfaEnabled ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-normal leading-relaxed mt-1 dark:text-slate-300">
                    Require a 6-digit One-Time Security PIN sent to your email (<strong className="text-slate-900 font-semibold dark:text-white">{activeUser?.email || profileForm.email}</strong>) every time you sign in.
                  </p>
                </div>
              </div>

              <div className="shrink-0 sm:pl-2 w-full sm:w-44 flex sm:justify-end">
                <button
                  type="button"
                  disabled={isTogglingMfa}
                  onClick={() => handleToggleMfa(!mfaEnabled)}
                  className={`w-full sm:w-44 py-2.5 px-4 text-xs font-bold rounded-xl transition cursor-pointer shadow-xs flex items-center justify-center gap-1.5 ${
                    mfaEnabled
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-300'
                      : 'bg-[#7c191e] hover:bg-[#5b1216] text-white shadow-sm'
                  }`}
                >
                  {isTogglingMfa ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Updating...
                    </>
                  ) : mfaEnabled ? (
                    'Disable 2FA'
                  ) : (
                    'Enable 2FA'
                  )}
                </button>
              </div>
            </div>

            {/* Inactivity Auto-Logout Configuration Card */}
            <div className="p-5 border border-slate-200 bg-slate-50/70 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 select-none shadow-xs dark:bg-slate-800/60 dark:border-slate-700">
              <div className="flex items-start gap-4 flex-1 min-w-0">
                <div className="p-3 rounded-xl shrink-0 mt-0.5 bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      Inactivity Auto-Logout
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0 ${
                      inactivityTimeout === 'none'
                        ? 'bg-slate-200 text-slate-800 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        : 'bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                    }`}>
                      {inactivityTimeout === 'none' ? 'Disabled' : `${inactivityTimeout} mins`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-normal leading-relaxed mt-1 dark:text-slate-300">
                    Automatically sign out and return to the login screen when there is no user activity (mouse, typing, touch) on CareerPath.
                  </p>
                </div>
              </div>

              <div className="shrink-0 sm:pl-2 w-full sm:w-44 flex sm:justify-end">
                <select
                  value={inactivityTimeout}
                  onChange={(e) => handleInactivityTimeoutChange(e.target.value)}
                  className="w-full sm:w-44 bg-white border border-slate-300 text-slate-900 font-semibold text-xs rounded-xl px-3.5 py-2.5 shadow-xs hover:border-slate-400 focus:ring-2 focus:ring-[#7c191e]/20 focus:border-[#7c191e] cursor-pointer dark:bg-slate-900 dark:border-slate-700 dark:text-white"
                >
                  <option value="5">5 Minutes</option>
                  <option value="10">10 Minutes</option>
                  <option value="15">15 Minutes</option>
                  <option value="20">20 Minutes (Default)</option>
                  <option value="30">30 Minutes</option>
                  <option value="60">60 Minutes (1 Hour)</option>
                  <option value="none">None (Disabled)</option>
                </select>
              </div>
            </div>

            {/* Password edit inputs */}
            <div className="space-y-4 text-xs font-semibold">
              <div className="space-y-1 relative">
                <label className="text-slate-800 block font-bold text-xs dark:text-slate-200">Current Account Password</label>
                <div className="relative">
                  <input
                    type={showOldPass ? 'text' : 'password'}
                    required
                    placeholder="Enter your current password..."
                    value={passwordForm.oldPassword}
                    onChange={(e) => setPasswordForm({...passwordForm, oldPassword: e.target.value})}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl px-3.5 py-2.5 font-bold transition focus:ring-2 focus:ring-[#7c191e]/20 focus:border-[#7c191e] dark:bg-slate-900 dark:border-slate-700 dark:text-white placeholder:text-slate-400 shadow-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPass(!showOldPass)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showOldPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1 relative">
                  <label className="text-slate-800 block font-bold text-xs dark:text-slate-200">New Password</label>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      placeholder="Enter new password..."
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({...passwordForm, newPassword: e.target.value})}
                      className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl px-3.5 py-2.5 font-bold transition focus:ring-2 focus:ring-[#7c191e]/20 focus:border-[#7c191e] dark:bg-slate-900 dark:border-slate-700 dark:text-white placeholder:text-slate-400 shadow-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass(!showNewPass)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  
                  {passwordForm.newPassword && (
                    <div className="pt-2 space-y-1">
                      <div className="flex justify-between items-center text-[10px] font-bold">
                        <span className="text-slate-500 dark:text-slate-400">Password Strength:</span>
                        <span className={`text-[9px] uppercase px-2 py-0.5 rounded font-extrabold ${
                          strength.score <= 1 ? 'text-rose-700 bg-rose-50 border border-rose-200' :
                          strength.score === 2 ? 'text-amber-700 bg-amber-50 border border-amber-200' :
                          strength.score === 3 ? 'text-sky-700 bg-sky-50 border border-sky-200' :
                          'text-emerald-700 bg-emerald-50 border border-emerald-200'
                        }`}>{strength.label}</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden dark:bg-slate-700">
                        <div className={`h-full transition-all duration-300 ${strength.color}`} style={{ width: `${(strength.score + 1) * 20}%` }}></div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-slate-800 block font-bold text-xs dark:text-slate-200">Confirm New Password</label>
                  <input
                    type="password"
                    placeholder="Re-type new password..."
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({...passwordForm, confirmPassword: e.target.value})}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl px-3.5 py-2.5 font-bold transition focus:ring-2 focus:ring-[#7c191e]/20 focus:border-[#7c191e] dark:bg-slate-900 dark:border-slate-700 dark:text-white placeholder:text-slate-400 shadow-xs"
                  />
                </div>
              </div>
            </div>

            {/* Recovery security question */}
            <div className="p-5 border border-slate-200 bg-slate-50/90 rounded-2xl space-y-3.5 text-xs font-semibold shadow-xs dark:bg-slate-800/60 dark:border-slate-700">
              <span className="text-[11px] text-slate-500 font-extrabold uppercase tracking-wider block dark:text-slate-400">Credentials Recovery Config</span>
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-slate-800 block font-bold text-xs dark:text-slate-200">Recovery Question Selection</label>
                  <select
                    value={passwordForm.securityQuestion}
                    onChange={(e) => setPasswordForm({...passwordForm, securityQuestion: e.target.value})}
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl p-2.5 font-bold focus:ring-2 focus:ring-[#7c191e]/20 focus:border-[#7c191e] dark:bg-slate-900 dark:border-slate-700 dark:text-white shadow-xs"
                  >
                    <option value="school">What elementary school did you attend?</option>
                    <option value="pet">What was the name of your first childhood pet?</option>
                    <option value="city">In what city or municipality were you born?</option>
                    <option value="mother">What is your mother's maiden name?</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-800 block font-bold text-xs dark:text-slate-200">Answer Verification Key</label>
                  <input
                    type="text"
                    value={passwordForm.securityAnswer}
                    onChange={(e) => setPasswordForm({...passwordForm, securityAnswer: e.target.value})}
                    placeholder="Type recovery key response..."
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl p-2.5 font-bold focus:ring-2 focus:ring-[#7c191e]/20 focus:border-[#7c191e] dark:bg-slate-900 dark:border-slate-700 dark:text-white shadow-xs placeholder:text-slate-400"
                  />
                </div>
              </div>
            </div>

            {/* Reset Defaults button */}
            <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs dark:bg-rose-950/20 dark:border-rose-900">
              <div>
                <span className="font-extrabold text-slate-900 block dark:text-rose-200">Reset settings database</span>
                <span className="text-[11px] text-slate-600 leading-relaxed block dark:text-slate-400">Restore original font scaling, theme profiles, and session timeouts.</span>
              </div>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl transition uppercase cursor-pointer shrink-0 shadow-xs"
              >
                Reset
              </button>
            </div>

          </div>

          <div 
            className="p-4 border-t flex justify-end"
            style={{ 
              backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
              borderColor: isSystemDark ? '#334155' : '#f1f5f9' 
            }}
          >
            <button type="submit" className="px-5 py-2 bg-slate-850 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5 dark:bg-slate-700 dark:hover:bg-slate-600">
              <Save className="w-3.5 h-3.5" /> Save Security
            </button>
          </div>
        </form>
      )}

      {/* VIEW: Help & Support */}
      {currentView === 'help' && (
        <form 
          onSubmit={handleSupportSubmit} 
          className="rounded-3xl border shadow-md overflow-hidden transition-colors duration-300"
          style={containerStyle}
        >
          <div 
            className="p-5 border-b flex items-center gap-3"
            style={{ borderColor: isSystemDark ? '#334155' : '#f1f5f9' }}
          >
            <button type="button" onClick={() => setCurrentView('main')} className="p-1 hover:bg-slate-100 rounded-lg text-slate-550 transition cursor-pointer dark:hover:bg-slate-800">
              <ArrowLeft className="w-5 h-5" style={{ color: isSystemDark ? '#ffffff' : '#000000' }} />
            </button>
            <h3 className="text-sm font-extrabold">Help and Support</h3>
          </div>

          <div className="p-6 space-y-5 text-xs">
            <div 
              className="p-4 border rounded-2xl space-y-2 leading-relaxed"
              style={{ 
                backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
                borderColor: isSystemDark ? '#334155' : '#f1f5f9',
                color: isSystemDark ? '#cbd5e1' : '#475569' 
              }}
            >
              <span className="text-[10px] text-[#1e4620] font-extrabold uppercase tracking-wider block dark:text-emerald-400">BSC System Directory Links</span>
              <p>For tracer corrections, password resets, or official student evaluations, contact the IT Bureau.</p>
              <div className="pt-2 text-[10px] font-bold text-slate-500 space-y-1 font-mono dark:text-slate-400">
                <p>Website: <a href="https://bsc.edu.ph" target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline dark:text-blue-400">www.bsc.edu.ph</a></p>
                <p>Helpdesk: <a href="support@bsc.edu.ph" target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline dark:text-blue-400">support@bsc.edu.ph</a></p>
                <p>Registrar: (+63) 987 654 3210</p>
              </div>
            </div>

            <div className="space-y-4 font-semibold text-slate-655 dark:text-slate-355">
              <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">Send Quick Support Ticket</span>
              
              <div className="space-y-1">
                <label className="text-slate-400 block font-bold">Ticket Subject Summary</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tracer completion bar error"
                  value={supportTicket.subject}
                  onChange={(e) => setSupportTicket({...supportTicket, subject: e.target.value})}
                  className="w-full border rounded-xl p-2.5 font-bold"
                  style={{ 
                    backgroundColor: isSystemDark ? '#1e293b' : '#ffffff',
                    borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                    color: isSystemDark ? '#f1f5f9' : '#1e293b'
                  }}
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-455 block font-bold">Description message details</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Explain the issues encountered in details..."
                  value={supportTicket.message}
                  onChange={(e) => setSupportTicket({...supportTicket, message: e.target.value})}
                  className="w-full border rounded-xl p-2.5 leading-relaxed"
                  style={{ 
                    backgroundColor: isSystemDark ? '#1e293b' : '#ffffff',
                    borderColor: isSystemDark ? '#334155' : '#e2e8f0',
                    color: isSystemDark ? '#f1f5f9' : '#1e293b'
                  }}
                />
              </div>
            </div>
          </div>

          <div 
            className="p-4 border-t flex justify-end"
            style={{ 
              backgroundColor: isSystemDark ? '#111827' : '#f8fafc',
              borderColor: isSystemDark ? '#334155' : '#f1f5f9' 
            }}
          >
            <button type="submit" className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1.5 dark:bg-slate-700 dark:hover:bg-slate-600">
              <Mail className="w-3.5 h-3.5" /> Submit Ticket
            </button>
          </div>
        </form>
      )}

      {/* VIEW: About */}
      {currentView === 'about' && (
        <div 
          className="rounded-3xl border shadow-md overflow-hidden text-center transition-colors duration-300"
          style={containerStyle}
        >
          <div 
            className="p-5 border-b flex items-center gap-3"
            style={{ borderColor: isSystemDark ? '#334155' : '#f1f5f9' }}
          >
            <button type="button" onClick={() => setCurrentView('main')} className="p-1 hover:bg-slate-100 rounded-lg text-slate-550 transition cursor-pointer dark:hover:bg-slate-800">
              <ArrowLeft className="w-5 h-5" style={{ color: isSystemDark ? '#ffffff' : '#000000' }} />
            </button>
            <h3 className="text-sm font-extrabold">About</h3>
          </div>

          <div className="p-8 space-y-5 text-slate-600 font-semibold text-xs">
            <div className="w-16 h-16 rounded-2xl bg-white flex items-center justify-center mx-auto shadow-md border border-slate-200/80 p-2.5 dark:bg-slate-800 dark:border-slate-700">
              <img src="/assets/careerpath.png?v=2" alt="CareerPath Logo" className="w-full h-full object-contain" />
            </div>

            <div className="space-y-1">
              <h4 className="font-extrabold text-slate-800 text-sm dark:text-white">BSC CareerPath Tracer Portal</h4>
            </div>

            <p className="max-w-xs mx-auto leading-relaxed text-slate-500 font-medium">
              This system facilitates post-graduate tracking, curricular analytics, and job placement assistance under CHED directives for Batanes State College.
            </p>

            <div 
              className="py-3.5 px-5 rounded-2xl border bg-slate-50/60 dark:bg-slate-800/40 max-w-xs mx-auto space-y-1.5 transition-colors"
              style={{ borderColor: isSystemDark ? '#334155' : '#e2e8f0' }}
            >
              <p className="text-[10px] font-black uppercase tracking-wider text-[#7c191e] dark:text-rose-400">
                Developers
              </p>
              <div className="space-y-1 font-bold text-slate-700 text-xs dark:text-slate-200">
                <p>Sheena Rose M. De Guzman</p>
                <p>Teresa Jane Sotto</p>
                <p>Stephen D. Evina</p>
              </div>
            </div>

            <div 
              className="pt-4 border-t text-[10px] text-slate-400 font-bold space-y-0.5"
              style={{ borderColor: isSystemDark ? '#334155' : '#f1f5f9' }}
            >
              <p>Batanes State College &copy; 2026</p>
              <p>Basco, Batanes, Philippines</p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
