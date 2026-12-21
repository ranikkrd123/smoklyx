import { Link } from 'react-router-dom';
import LegalPage, { Mail } from '../components/LegalPage.jsx';

const UPDATED = '21 December 2026';

const SECTIONS = [
    ['using', 'Using Smokly X'],
    ['account', 'Your account'],
    ['not-medical', 'Not medical advice'],
    ['your-data', 'What you log'],
    ['community', 'Leaderboard and buddies'],
    ['rules', 'What is not allowed'],
    ['service', 'The service'],
    ['ending', 'Ending your use'],
    ['liability', 'Our responsibility to you'],
    ['changes', 'Changes to these terms'],
    ['contact', 'Contact'],
];

export default function Terms() {
    return (
        <LegalPage
            title="Terms of service"
            eyebrow="The agreement"
            lead="These terms are the agreement between you and Smokly X. By creating an account or using the app, you accept them. If you do not agree, please do not use the app."
            updated={UPDATED}
            sections={SECTIONS}
            summary={[
                'Smokly X is a free tracking tool for adults. It is not medical advice or treatment.',
                'What you log stays yours. You can download it or delete your account at any time.',
                'Use the app honestly and do not misuse it or other people’s accounts.',
            ]}
        >
            <section id="using">
                <h2>Using Smokly X</h2>
                <p>Smokly X lets you log cigarettes and other nicotine products, see your own patterns, and set goals for cutting down. It is free to use.</p>
                <p>You must be at least 18 years old, or the legal age for buying tobacco where you live if that is higher, to use it.</p>
            </section>

            <section id="account">
                <h2>Your account</h2>
                <ul>
                    <li>Give a real email address that you can read. We use it for sign-in and for password resets.</li>
                    <li>Keep your password to yourself. You are responsible for what happens in your account.</li>
                    <li>One person, one account. Do not create accounts for other people or by automated means.</li>
                    <li>If you think someone else has used your account, change your password and write to <Mail />.</li>
                </ul>
            </section>

            <section id="not-medical">
                <h2>Not medical advice</h2>
                <p>Smokly X is a self-tracking tool. The numbers, recovery timeline, health estimates, tips and reminders it shows are general information based on what you log. They are not a diagnosis, treatment or medical advice, and they are not tailored to your health.</p>
                <p>Do not rely on the app in place of a doctor. If you want help quitting, or you are worried about your health, talk to a doctor or a quit line. In an emergency, call your local emergency number.</p>
            </section>

            <section id="your-data">
                <h2>What you log</h2>
                <p>What you enter in the app belongs to you. You give us permission to store and process it only so that the app can work for you, as described in the <Link to="/privacy">privacy policy</Link>.</p>
                <p>The app is only as accurate as what you log. Money saved, streaks and similar figures are estimates.</p>
            </section>

            <section id="community">
                <h2>Leaderboard and buddies</h2>
                <ul>
                    <li>Your name and weekly progress appear on the leaderboard to other signed-in people, and your buddies can see a summary of your progress.</li>
                    <li>Choose a name you are comfortable showing to others. Do not use a name that is offensive or that pretends to be someone else.</li>
                    <li>Send buddy invites only to people who would welcome them.</li>
                </ul>
            </section>

            <section id="rules">
                <h2>What is not allowed</h2>
                <ul>
                    <li>Using the app if you are under the age given above.</li>
                    <li>Trying to get into another person’s account or data.</li>
                    <li>Probing, overloading or disrupting the service, or getting around its limits.</li>
                    <li>Collecting other people’s information from the app, or using the app to harass anyone.</li>
                    <li>Using the app to advertise or sell tobacco or nicotine products.</li>
                    <li>Using the app in any way that breaks the law.</li>
                </ul>
            </section>

            <section id="service">
                <h2>The service</h2>
                <p>We work to keep Smokly X running and your data safe, but we provide the app as it is. We may add, change or remove features, and the app may sometimes be unavailable. We do not promise that it will be free of errors or that it will help you reach any particular goal.</p>
                <p>The name, logo, design and software of Smokly X belong to us. You may use the app for your own personal, non-commercial purposes.</p>
            </section>

            <section id="ending">
                <h2>Ending your use</h2>
                <p>You can stop using Smokly X at any time and delete your account from your <Link to="/profile">profile</Link>. We suggest downloading your data first, because deletion cannot be undone.</p>
                <p>We may suspend or close an account that breaks these terms or puts the service or other people at risk.</p>
            </section>

            <section id="liability">
                <h2>Our responsibility to you</h2>
                <p>Smokly X is a free tool that you use at your own choice. To the extent the law allows, we are not liable for indirect or consequential losses, for loss of data, or for decisions about your health made on the basis of the app.</p>
                <p>Nothing in these terms takes away rights that the law where you live gives you and that cannot be limited by agreement.</p>
            </section>

            <section id="changes">
                <h2>Changes to these terms</h2>
                <p>If we change these terms, we will update this page and the date at the top. If you keep using the app after a change, you accept the new terms.</p>
            </section>

            <section id="contact">
                <h2>Contact</h2>
                <p>Questions about these terms: <Mail />. See also our <Link to="/privacy">privacy policy</Link>.</p>
            </section>
        </LegalPage>
    );
}
