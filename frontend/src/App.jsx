// frontend/src/App.jsx
import { useState, Suspense, lazy } from 'react';
import './App.css';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Sizing = lazy(() => import('./pages/Sizing'));
const Forecast = lazy(() => import('./pages/Forecast'));
const Autoconsumption = lazy(() => import('./pages/Autoconsumption'));
const Maintenance = lazy(() => import('./pages/Maintenance'));
const ROI = lazy(() => import('./pages/ROI'));
const Mix = lazy(() => import('./pages/Mix'));
const Placement = lazy(() => import('./pages/Placement'));
import logoUrl from './assets/logo.jpeg';
import api from './api';

const tabs = [
  { key: 'dashboard', label: 'Tableau de bord', component: Dashboard },
  { key: 'sizing', label: 'Dimensionnement', component: Sizing },
  { key: 'forecast', label: 'Prédiction', component: Forecast },
  { key: 'autocons', label: 'Autoconsommation', component: Autoconsumption },
  { key: 'maintenance', label: 'Maintenance', component: Maintenance },
  { key: 'roi', label: 'Rentabilité', component: ROI },
  { key: 'mix', label: 'Mix Énergétique', component: Mix },
  { key: 'placement', label: 'Placement', component: Placement },
];

function App() {
  const [active, setActive] = useState('dashboard');
  const [theme, setTheme] = useState('light');
  const [entered, setEntered] = useState(false);
  const [search, setSearch] = useState('');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin');
  const [confirm, setConfirm] = useState('admin');
  const [formError, setFormError] = useState('');
  const [regRole, setRegRole] = useState('client');
  const [user, setUser] = useState(null);
  const [registerMode, setRegisterMode] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [globalPeriod, setGlobalPeriod] = useState('day');
  const [menuOpen, setMenuOpen] = useState(false);
  const availableTabs = (user && user.role === 'admin') ? tabs : tabs.filter(t => ['dashboard', 'forecast'].includes(t.key));
  const filteredTabs = availableTabs.filter(t => t.label.toLowerCase().includes(search.toLowerCase()));
  const activeTab = availableTabs.find(t => t.key === active) || availableTabs[0];
  const ActiveComp = activeTab.component;

  const doLogin = async () => {
    try {
      const { data } = await api.post('/auth/login', { username, password });
      if (data && data.ok) { setEntered(true); setUser(data.user); }
      else alert('Identifiants invalides');
    } catch (e) {
      alert('Identifiants invalides');
    }
  };
  const doRegister = async () => {
    if (!username || !password) { setFormError('Veuillez remplir tous les champs'); return; }
    if (password !== confirm) { setFormError('Les mots de passe ne correspondent pas'); return; }
    setFormError('');
    try {
      const { data } = await api.post('/auth/register', { username, password, role: regRole });
      if (data && data.ok) { setEntered(true); setUser(data.user); }
    } catch (e) {
      const msg = e.response?.data?.error === 'username_taken' ? "Nom d'utilisateur déjà pris" : 'Erreur de création de compte';
      setFormError(msg);
    }
  };
  const doLogout = () => {
    setEntered(false);
    setUsername('');
    setPassword('');
    setConfirm('');
    setRegRole('client');
    setActive('dashboard');
    setUser(null);
  };

  return (
    <div className={`container ${theme === 'dark' ? 'theme-dark' : 'theme-light'}`}>
      {!entered ? (
        <div className="landing hero">
          <div className="hero-inner">
            <img src={logoUrl} className="logo-large" alt="Logo" onError={(e) => { e.currentTarget.src = '/logo.png'; }} />
            <div className="hero-title">Énergie verte</div>
            <div className="hero-sub">Pour tous • Solutions durables</div>
            <div className="hero-actions">
              <div className="mode-switch">
                <button className={`btn btn-outline${!registerMode ? ' active' : ''}`} onClick={() => setRegisterMode(false)}>Connexion</button>
                <button className={`btn btn-outline${registerMode ? ' active' : ''}`} onClick={() => setRegisterMode(true)}>Créer un compte</button>
              </div>
              <input className="login-input" placeholder="Nom d'utilisateur" value={username} onChange={(e) => setUsername(e.target.value)} />
              <input className="login-input" type="password" placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} />
              {registerMode && (
                <>
                  <input className="login-input" type="password" placeholder="Confirmer le mot de passe" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                  <select className="login-input" value={regRole} onChange={(e) => setRegRole(e.target.value)}>
                    <option value="client">Client</option>
                    {user?.role === 'admin' && <option value="admin">Administrateur</option>}
                  </select>
                  <div className="form-note">Choix du rôle (admin disponible uniquement pour les administrateurs)</div>
                </>
              )}
              {formError && <div className="error-text">{formError}</div>}
              <button className="btn hero-cta" onClick={registerMode ? doRegister : doLogin}>{registerMode ? 'Créer un compte' : 'Se connecter'}</button>
              <button className="btn btn-outline" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? 'Clair' : 'Sombre'}</button>
            </div>
          </div>
        </div>
      ) : (
        <div className={`layout ${collapsed ? 'collapsed' : ''}`}>
          <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
            <div className="brand"><a href="https://www.univ-toliara.mg/" target="_blank" rel="noreferrer"><img src={logoUrl} className="logo" alt="Logo" onError={(e) => { e.currentTarget.src = '/logo.png'; }} /></a> Gestion éolienn</div>
            <nav className="nav-items">
              {filteredTabs.map(t => (
                <button key={t.key} className={active === t.key ? 'active' : ''} onClick={() => setActive(t.key)} title={t.label}><span className="nav-label">{t.label}</span></button>
              ))}
            </nav>
          </aside>
          <div className="content">
            <header className="topbar">
              <button className="btn btn-topbar" onClick={() => setCollapsed(!collapsed)} title={collapsed ? 'Déployer' : 'Réduire'}>≡</button>
              <input className="search" placeholder="Rechercher…" value={search} onChange={(e) => setSearch(e.target.value)} />
              <select className="btn btn-topbar" value={globalPeriod} onChange={(e) => setGlobalPeriod(e.target.value)}>
                <option value="day">Jour</option>
                <option value="week">Semaine</option>
                <option value="month">Mois</option>
              </select>
              <div className="user-menu">
                <button className="avatar" onClick={() => setMenuOpen(!menuOpen)}>{(user?.username?.[0] || 'U').toUpperCase()}</button>
                {menuOpen && (
                  <div className="menu">
                    <div className="menu-role">{user?.role === 'admin' ? 'Admin' : 'Client'}</div>
                    <button onClick={() => { setMenuOpen(false); doLogout(); }}>Déconnexion</button>
                    <button onClick={() => { setMenuOpen(false); setTheme(theme === 'dark' ? 'light' : 'dark'); }}>{theme === 'dark' ? 'Clair' : 'Sombre'}</button>
                  </div>
                )}
              </div>
            </header>
            <section className="page-banner">
              <div className="page-title">Gestion éoliennes</div>
              <div className="page-sub">Université de Toliara — Présidence</div>
            </section>
            <main>
              <Suspense fallback={<div className="skeleton" style={{ height: 240 }} />}>{activeTab.key === 'dashboard' ? <ActiveComp globalPeriod={globalPeriod} /> : <ActiveComp />}</Suspense>
            </main>
            <div className="subscribe-bar">
              <input className="subscribe-input" placeholder="Entrez votre e-mail" />
              <button className="btn btn-primary">Abonnez-vous</button>
            </div>
            <footer className="footer">
              <div className="footer-grid">
                <div className="footer-brand">Gestion éoliennes</div>
                <div className="footer-col">
                  <div className="footer-title">Produits</div>
                  <ul>
                    <li>Thèmes</li>
                    <li>Modèles</li>
                    <li>Extensions</li>
                    <li>Widgets</li>
                    <li>Intégrations</li>
                  </ul>
                </div>
                <div className="footer-col">
                  <div className="footer-title">Catégories</div>
                  <ul>
                    <li>Énergie</li>
                    <li>Recherche</li>
                    <li>Partenariats</li>
                    <li>Vie étudiante</li>
                    <li>Média</li>
                  </ul>
                </div>
                <div className="footer-col">
                  <div className="footer-title">Société</div>
                  <ul>
                    <li>À propos</li>
                    <li>Blog</li>
                    <li>Contacts</li>
                    <li>Programme</li>
                    <li>Brand</li>
                  </ul>
                </div>
                <div className="footer-col">
                  <div className="footer-title">Assistance</div>
                  <ul>
                    <li>Guide</li>
                    <li>Signaler</li>
                    <li>Sitemap</li>
                    <li>Confidentialité</li>
                    <li>Support</li>
                  </ul>
                </div>
              </div>
              <div className="footer-meta">© 2025 — Tous droits réservés</div>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}

export default App
