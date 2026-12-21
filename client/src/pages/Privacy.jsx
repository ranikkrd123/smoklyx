import { Link } from 'react-router-dom';
import LegalPage, { Mail } from '../components/LegalPage.jsx';

const UPDATED = '21 December 2026';

const SECTIONS = [
    ['what-we-collect', 'What we collect'],
    ['how-we-use-it', 'How we use it'],
    ['who-can-see-it', 'Who can see it'],
    ['other-services', 'Other services we rely on'],
    ['cookies', 'Cookies and storage on your device'],
    ['how-long', 'How long we keep it'],
    ['your-choices', 'Your choices'],
    ['security', 'Security'],
    ['age', 'Age'],
    ['changes', 'Changes to this policy'],
    ['contact', 'Contact'],
];

export default function Privacy() {
    return (
        <LegalPage
            title="Privacy policy"
            eyebrow="Your data"
            lead="Smokly X is a tool for tracking your own smoking. What you log is personal, so this page says plainly what we keep, why, and how you can take it with you or delete it."
            updated={UPDATED}
            sections={SECTIONS}
            summary={[
                'We keep only what the app needs to work: your account and what you log.',
                'We do not sell your data, show ads, or use advertising or analytics trackers.',
                'You can download everything you have logged, and delete your account, from your profile.',
            ]}
        >
            <section id="what-we-collect">
                <h2>What we collect</h2>
                <h3>Your account</h3>
                <ul>
                    <li>Your name and email address.</li>
                    <li>Your password, stored only as a one-way hash. We cannot read it.</li>
                    <li>If you sign in with Google: your Google account ID, name, email address and profile picture. We do not receive your Google password, contacts or anything else from your Google account.</li>
                </ul>
                <h3>What you log</h3>
                <ul>
                    <li>Each cigarette you log, with its time and, if you add them, a trigger, a mood and a short note.</li>
                    <li>Other nicotine products you log, such as a vape, gum or a patch.</li>
                    <li>Craving SOS sessions: how strong the craving was before and after, what you tried, and how it ended.</li>
                    <li>Your settings and goals: daily limit, cigarette price, reduction plan, quit goals and reflections.</li>
                    <li>What the app works out from these: streaks, points, achievements and weekly summaries.</li>
                </ul>
                <h3>Notifications</h3>
                <ul>
                    <li>Your notification choices and your time zone, so reminders arrive at the right time of day.</li>
                    <li>If you turn on push notifications: the address your browser gives us for sending them, and a device name such as “Chrome on Android”.</li>
                </ul>
                <h3>Buddies</h3>
                <ul>
                    <li>Your invite code and the list of people you have connected with.</li>
                </ul>
                <h3>Technical data</h3>
                <ul>
                    <li>Like any website, the servers that run Smokly X receive your IP address and browser type when you use it. Our hosting provider may keep these in logs for a limited time for security and troubleshooting.</li>
                </ul>
                <p>We do not ask for your location, contacts, photos or payment details.</p>
            </section>

            <section id="how-we-use-it">
                <h2>How we use it</h2>
                <ul>
                    <li>To sign you in and keep your account safe.</li>
                    <li>To show you your own counts, charts, streaks and progress.</li>
                    <li>To send the reminders and notifications you have switched on.</li>
                    <li>To send account emails: a welcome message when you sign up, and a password reset link when you ask for one.</li>
                    <li>To email you a weekly report, and reminders or limit alerts if you switch those on. Every such email has a link to stop them, and you can change this in notification settings.</li>
                    <li>To show the leaderboard and your buddies’ progress, as described below.</li>
                    <li>To fix problems and prevent misuse of the service.</li>
                </ul>
                <p>We do not use your data for advertising, and we do not use it to make automated decisions about you.</p>
            </section>

            <section id="who-can-see-it">
                <h2>Who can see it</h2>
                <ul>
                    <li><strong>You.</strong> Everything you log is shown to you in the app.</li>
                    <li><strong>Other signed-in people, on the leaderboard.</strong> The leaderboard shows your name with your cigarette total for the week, or how much you have improved. It does not show your email, notes, moods or triggers. If you would rather not appear under your real name, you can change your name in your profile.</li>
                    <li><strong>Your buddies.</strong> People you connect with can see your name and a summary of your progress, such as your streak and your recent totals. They cannot see your notes, moods or triggers. You can remove a buddy at any time.</li>
                    <li><strong>The people who run Smokly X.</strong> Administrators can see accounts and logged data in order to run the service and help with problems.</li>
                    <li><strong>Anyone you share with.</strong> A share card leaves the app only when you choose to share or download it.</li>
                </ul>
                <p>We do not sell or rent your data. We would disclose it only if the law required us to.</p>
            </section>

            <section id="other-services">
                <h2>Other services we rely on</h2>
                <ul>
                    <li><strong>Hosting.</strong> The app and its database run on servers rented from a hosting provider, which stores the data on our behalf.</li>
                    <li><strong>Google sign-in.</strong> Only if you choose “Continue with Google”. Google then tells us who you are; how Google handles your data is covered by Google’s own privacy policy.</li>
                    <li><strong>Push notifications.</strong> These are delivered through the service run by your browser’s maker, such as Google, Apple or Mozilla. They pass the notification on to your device.</li>
                    <li><strong>Email.</strong> Emails are sent through our email provider, which sees your email address and the message.</li>
                    <li><strong>Fonts.</strong> The site loads its fonts from Bunny Fonts, which receives your IP address in order to send them and says it does not track visitors.</li>
                </ul>
            </section>

            <section id="cookies">
                <h2>Cookies and storage on your device</h2>
                <p>We use only what is needed to make the app work. There are no advertising or tracking cookies.</p>
                <ul>
                    <li><strong>Sign-in cookie.</strong> Keeps you signed in for up to 90 days from your last visit, or until you close the browser if you untick “Keep me signed in”. Logging out removes it.</li>
                    <li><strong>Google sign-in cookie.</strong> A short-lived cookie that protects the Google sign-in step. It lasts at most ten minutes.</li>
                    <li><strong>App storage.</strong> Your browser stores your theme choice, a copy of your latest dashboard so the app opens offline, and anything you log while offline until it can be sent.</li>
                </ul>
            </section>

            <section id="how-long">
                <h2>How long we keep it</h2>
                <p>We keep your account and what you have logged for as long as your account exists. When you delete your account, your account and the data linked to it are removed from our database. Copies in routine backups and server logs, where they exist, expire on their own schedule.</p>
            </section>

            <section id="your-choices">
                <h2>Your choices</h2>
                <ul>
                    <li><strong>See and correct.</strong> Change your name, email and settings in your <Link to="/profile">profile</Link>.</li>
                    <li><strong>Take a copy.</strong> Download everything you have logged as a spreadsheet file from your profile, under “Your data”.</li>
                    <li><strong>Delete.</strong> Delete your account from your profile. This cannot be undone.</li>
                    <li><strong>Notifications and emails.</strong> Switch any of them off in notification settings, in your browser, or with the link at the bottom of any notification email.</li>
                    <li><strong>Google.</strong> You can remove Smokly X’s access in your Google account’s security settings.</li>
                </ul>
                <p>Depending on where you live, the law may give you further rights over your data, such as the right to object to how it is used or to complain to a data protection authority. To use any of these, or if you cannot sign in, write to <Mail />.</p>
            </section>

            <section id="security">
                <h2>Security</h2>
                <p>The site is served over an encrypted connection, passwords are stored as one-way hashes, and the sign-in cookie cannot be read by scripts on the page. No service can promise perfect security, so please choose a password you do not use anywhere else.</p>
            </section>

            <section id="age">
                <h2>Age</h2>
                <p>Smokly X is meant for adults who smoke or use nicotine. It is not intended for anyone under 18, and we do not knowingly collect data from children. If you believe a child has made an account, write to us and we will remove it.</p>
            </section>

            <section id="changes">
                <h2>Changes to this policy</h2>
                <p>If we change this policy, we will update this page and the date at the top.</p>
            </section>

            <section id="contact">
                <h2>Contact</h2>
                <p>Questions about your data or this policy: <Mail />. See also our <Link to="/terms">terms of service</Link>.</p>
                <p className="sx-legal__note">Smokly X is a self-tracking tool, not medical advice. If you want help quitting, talk to a doctor.</p>
            </section>
        </LegalPage>
    );
}
