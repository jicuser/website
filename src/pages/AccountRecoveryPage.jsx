import React from 'react';
import { Link } from 'react-router-dom';

export default function AccountRecoveryPage() {
  return (
    <main className="admin-login-page">
      <section className="admin-login-card jic-popup-surface" aria-labelledby="recovery-title">
        <h1 id="recovery-title">Account help</h1>
        <p>Contact the JIC team to change your username or password.</p>
        <Link to="/contact" className="admin-button">
          Contact the JIC office
        </Link>
        <p>
          If you have requested an account, the team will arrange your login after reviewing it.
        </p>
        <Link className="admin-login-back" to="/portal">
          My JIC sign in
        </Link>
        <Link className="admin-login-back" to="/">
          Back to website
        </Link>
      </section>
    </main>
  );
}
