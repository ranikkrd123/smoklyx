import { useEffect, useRef } from 'react';
import { Link, Navigate } from 'react-router-dom';
import gsap from 'gsap';
import Icon from '../components/Icon.jsx';
import { TopBar, Footer, ScrollManager } from '../components/AppShell.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useBodyClass, prefersReducedMotion } from '../lib/hooks.js';
import '../styles/frontend-landing.css';

const STEPS = [
    { icon: 'plus-circle', title: 'Log it, honestly', desc: 'One tap when you smoke. Pick what set it off — stress, boredom, after food, company or plain habit.' },
    { icon: 'timer', title: 'Watch the gap', desc: 'A live timer shows how long it has been since the last one. Set a gap you want to hold and see how close you get.' },
    { icon: 'trending-down', title: 'Bring the number down', desc: 'Set a daily limit or a gradual plan. The calendar turns green on the days you stayed under it.' },
];

const FEATURES = [
    { icon: 'target', tone: 'clay', title: 'A daily limit you choose', desc: 'See how many you have left today, and a gentle nudge before you reach it.' },
    { icon: 'wind', tone: 'sage', title: 'A pause for cravings', desc: 'Start a 5, 10 or 15 minute delay, or breathe with the circle until the urge passes.' },
    { icon: 'lightbulb', tone: 'amber', title: 'Patterns, not lectures', desc: 'Your busiest hours and most common triggers, worked out from your own log.' },
    { icon: 'wallet', tone: 'sage', title: 'What it costs you', desc: 'Money spent today and this month, and a savings goal to aim the difference at.' },
    { icon: 'calendar-days', tone: 'clay', title: 'A month at a glance', desc: 'Green, amber and red days on one calendar, so a rough day stays one day.' },
    { icon: 'award', tone: 'amber', title: 'Small wins that count', desc: 'Badges, streaks and levels for the things that are actually hard: waiting and staying under.' },
];

const SAMPLE_WEEK = [['M', 92], ['T', 84], ['W', 88], ['T', 70], ['F', 74], ['S', 58], ['S', 46]];

export default function Landing() {
    useBodyClass('glass-body fe-landing-body antialiased');
    const { user } = useAuth();
    const root = useRef(null);

    useEffect(() => {
        document.title = 'Smokly X — Smoke a little less than yesterday';
    }, []);

    // Content is fully visible without motion; this only adds a soft rise on arrival.
    useEffect(() => {
        if (prefersReducedMotion() || !root.current) return undefined;
        const ctx = gsap.context(() => {
            gsap.from('.fe-hero-reveal', { y: 18, opacity: 0, duration: 0.6, stagger: 0.07, ease: 'power2.out', clearProps: 'all' });
        }, root);
        let io = null;
        if (typeof IntersectionObserver !== 'undefined') {
            io = new IntersectionObserver(
                (entries, obs) => {
                    entries.forEach((entry) => {
                        if (!entry.isIntersecting) return;
                        obs.unobserve(entry.target);
                        gsap.from(entry.target, { y: 22, opacity: 0, duration: 0.55, ease: 'power2.out', clearProps: 'all' });
                    });
                },
                { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
            );
            root.current.querySelectorAll('.fe-reveal').forEach((el) => io.observe(el));
        }
        return () => {
            io?.disconnect();
            ctx.revert();
        };
    }, []);

    if (user) return <Navigate to="/dashboard" replace />;

    return (
        <>
            <a href="#main" className="sx-skip-link">Skip to content</a>
            <ScrollManager />
            <TopBar />
            <main id="main" className="fe-landing-main" ref={root}>
                <section className="fe-hero">
                    <div className="fe-hero__copy">
                        <p className="sx-eyebrow fe-hero-reveal">For people who smoke and want to smoke less</p>
                        <h1 className="sx-display fe-hero-reveal">Smoke a little less than yesterday.</h1>
                        <p className="sx-lead fe-hero-reveal">
                            Smokly X is a quiet counter for your cigarettes. Log each one in a tap, watch the gaps between them grow, and cut down at a pace you can actually keep.
                        </p>
                        <div className="fe-hero__cta fe-hero-reveal">
                            <Link to="/register" className="sx-btn sx-btn--primary sx-btn--lg">Start tracking free</Link>
                            <a href="#how-it-works" className="sx-btn sx-btn--ghost sx-btn--lg">See how it works</a>
                        </div>
                        <ul className="fe-hero__notes fe-hero-reveal">
                            <li><Icon name="check" />Free to start</li>
                            <li><Icon name="check" />No guilt, no lectures</li>
                            <li><Icon name="check" />Installs like an app</li>
                        </ul>
                    </div>

                    {/* An illustration of the dashboard, not real data */}
                    <figure className="fe-sample fe-hero-reveal" aria-label="Example of a day in Smokly X">
                        <div className="fe-sample__card">
                            <div className="fe-sample__head">
                                <span className="sx-pill sx-pill--sage">Under your limit</span>
                                <span className="fe-sample__date">Example day</span>
                            </div>
                            <p className="fe-sample__count"><strong>6</strong><span>of 10 today</span></p>
                            <div className="sx-progress" aria-hidden="true"><span style={{ width: '60%' }} /></div>
                            <dl className="fe-sample__stats">
                                <div><dt>Since the last one</dt><dd>2h 14m</dd></div>
                                <div><dt>Longest gap today</dt><dd>3h 05m</dd></div>
                            </dl>
                            <div className="fe-sample__week" aria-hidden="true">
                                {SAMPLE_WEEK.map(([day, h], i) => (
                                    <div className="fe-sample__bar" key={i}><span style={{ height: `${h}%` }} /><em>{day}</em></div>
                                ))}
                            </div>
                        </div>
                        <div className="fe-sample__chip">
                            <Icon name="wind" />
                            <span>Craving? Wait 10 minutes with me.</span>
                        </div>
                    </figure>
                </section>

                <section id="how-it-works" className="fe-section fe-reveal">
                    <header className="fe-section__head">
                        <p className="sx-eyebrow">How it works</p>
                        <h2 className="sx-h2">Three small habits. That’s the whole method.</h2>
                    </header>
                    <ol className="fe-steps">
                        {STEPS.map((step, i) => (
                            <li className="fe-step" key={step.title}>
                                <span className="fe-step__num" aria-hidden="true">{i + 1}</span>
                                <Icon name={step.icon} className="fe-step__icon" />
                                <h3 className="sx-h4">{step.title}</h3>
                                <p>{step.desc}</p>
                            </li>
                        ))}
                    </ol>
                </section>

                <section id="features" className="fe-section fe-reveal">
                    <header className="fe-section__head">
                        <p className="sx-eyebrow">What’s inside</p>
                        <h2 className="sx-h2">Tools for the hard minutes</h2>
                        <p className="sx-lead">Everything is built around one idea: the urge passes if you give it a little time.</p>
                    </header>
                    <div className="fe-features">
                        {FEATURES.map((f) => (
                            <article className="fe-feature" key={f.title}>
                                <span className={`fe-feature__icon fe-feature__icon--${f.tone}`}><Icon name={f.icon} /></span>
                                <h3 className="fe-feature__title">{f.title}</h3>
                                <p className="fe-feature__desc">{f.desc}</p>
                            </article>
                        ))}
                    </div>
                </section>

                {/* A plain-spoken note instead of invented testimonials */}
                <section className="fe-section fe-reveal">
                    <div className="fe-letter">
                        <p className="sx-eyebrow">A note before you start</p>
                        <blockquote>
                            <p>
                                Most people don’t stop in one go. They cut down, slip, and cut down again. This app is built for that — it never calls a bad day a failure, it just shows you tomorrow’s number.
                            </p>
                        </blockquote>
                        <p className="fe-letter__foot">
                            Smokly X is a tracking tool, not medical treatment. If you want help quitting, a doctor or a quit line can give you support this app can’t.
                        </p>
                    </div>
                </section>

                <section className="fe-cta fe-reveal">
                    <h2 className="sx-h2">Start with today’s count.</h2>
                    <p>It takes a minute to set up, and the first thing you’ll see is where you actually stand.</p>
                    <Link to="/register" className="sx-btn sx-btn--ink sx-btn--lg">Get started free</Link>
                </section>
            </main>
            <Footer />
        </>
    );
}
