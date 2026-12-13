import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './style.css';

type ErrorBoundaryState = { error: Error | null };

class StartupErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    const detail = document.getElementById('boot-error');
    if (detail) detail.textContent = [error.stack || error.message, info.componentStack].filter(Boolean).join('\n\n');
    const status = document.getElementById('boot-status');
    if (status) status.style.display = 'block';
  }

  componentDidMount() {
    const status = document.getElementById('boot-status');
    if (status) status.style.display = 'none';
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', padding: 24, background: '#101319', color: '#f4f1e9', fontFamily: 'Segoe UI, Arial, sans-serif' }}>
          <section style={{ maxWidth: 900, margin: '8vh auto', padding: 24, border: '1px solid #725b35', borderRadius: 14, background: '#191e26' }}>
            <h1 style={{ color: '#e6c47d' }}>O painel Shalom não conseguiu iniciar</h1>
            <p>A falha foi capturada para evitar uma área preta sem explicação. Copie os detalhes abaixo para o suporte.</p>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: '#ffb5a8', fontSize: 12 }}>{this.state.error.stack || this.state.error.message}</pre>
            <button onClick={() => window.location.reload()} style={{ padding: '10px 16px', border: 0, borderRadius: 8, background: '#c7a568', color: '#171717', cursor: 'pointer' }}>Tentar abrir novamente</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

const container = document.getElementById('root');
if (!container) throw new Error('Elemento #root não encontrado no HTML do plugin.');
createRoot(container).render(
  <StartupErrorBoundary>
    <React.StrictMode><App /></React.StrictMode>
  </StartupErrorBoundary>
);
