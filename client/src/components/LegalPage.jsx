import { TopBar, Footer, ScrollManager } from './AppShell.jsx';
import { useBodyClass, useTitle } from '../lib/hooks.js';
import '../styles/legal.css';

// The address people write to about their data or these pages.
export const CONTACT_EMAIL = 'support@smoklyx.com';
export const Mail = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

/** The frame shared by the privacy policy and the terms: heading, short summary, contents list, then the text. */
export default function LegalPage({ title, eyebrow, lead, updated, summary, sections, children }) {
    useTitle(title);
    useBodyClass('glass-body antialiased');

    return (
        <>
            <a href="#main" className="sx-skip-link">Skip to content</a>
            <ScrollManager />
            <TopBar />
            <main id="main" className="sx-legal">
                <header className="sx-legal__head">
                    <p className="sx-eyebrow">{eyebrow}</p>
                    <h1 className="sx-h1">{title}</h1>
                    <p className="sx-legal__lead">{lead}</p>
                    <p className="sx-legal__meta">Last updated {updated}</p>
                </header>

                <section className="sx-legal__summary" aria-label="In short">
                    <h2>In short</h2>
                    <ul>
                        {summary.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                </section>

                <nav className="sx-legal__toc" aria-label="On this page">
                    <ol>
                        {sections.map(([id, label]) => (
                            <li key={id}><a href={`#${id}`}>{label}</a></li>
                        ))}
                    </ol>
                </nav>

                <article className="sx-legal__body">{children}</article>
            </main>
            <Footer />
        </>
    );
}
