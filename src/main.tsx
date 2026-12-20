import ReactDOM from 'react-dom/client';
import App from './App';
import CustomerApp from './customer/CustomerApp';

import './styles.css';
import './customer/phase3.css';
import './customer/discover.css';
import './customer/phase4-design.css';
import './theme44.css';
import './polish.css';

const isAdminPath = /^\/admin(?:\/|$)/.test(window.location.pathname);
const Root = isAdminPath ? App : CustomerApp;
ReactDOM.createRoot(document.getElementById('root')!).render(<Root />);

import './admin/console.css';
