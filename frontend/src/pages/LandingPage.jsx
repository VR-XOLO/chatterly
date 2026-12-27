import { useEffect } from 'react';
import { Link } from 'react-router';
import { buttonStyles } from '../components/buttonStyles.js';
import { DemoChat } from '../features/demo/DemoChat.jsx';

const REPO = 'https://github.com/VR-XOLO/chatterly';

const FEATURES = [
  [
    'Finding people',
    'Search for someone by username, or by their full email address. Your first message reaches them as a request, which they accept or decline.',
  ],
  [
    'Groups',
    'Up to 100 people. Admins add and remove members. Someone who joins later does not see what was written before, unless someone quotes it.',
  ],
  [
    'Photos and files',
    'Up to 10 in one message, each up to 10 MB. Everything shared in a chat is also listed in one place.',
  ],
  [
    'Voice messages',
    'Record up to 5 minutes and listen before you send. Play them at up to twice the speed, or jump to any part.',
  ],
  [
    'Emoji and GIFs',
    'Search every emoji by name, for messages and reactions, or send a GIF from KLIPY. A click stops a GIF that distracts you.',
  ],
  [
    'After sending',
    'Reply, react or forward. Edit a message for 15 minutes, or delete it for everyone within 48 hours.',
  ],
  [
    'Ticks',
    'One tick means sent, two mean delivered, and blue means read. Once a request is accepted, you also see when the other person is online.',
  ],
  [
    'Bad connections',
    'What you write while offline waits in the open tab and goes out, in order, when you are back.',
  ],
  [
    'AI, where you want it',
    'Ask the AI assistant questions in a chat of its own. In chats where AI is turned on, write @ai to ask it something in front of everyone. After 20 new messages, it can sum up what you missed, with links to the messages each point came from.',
  ],
];

const link = 'font-semibold text-link underline';

function Privacy() {
  return (
    <section
      aria-labelledby="privacy"
      className="mt-16 grid gap-x-12 gap-y-4 md:mt-24 md:grid-cols-3"
    >
      <h2 id="privacy" className="text-2xl font-bold">
        What is private, and what is not
      </h2>
      <div className="grid max-w-[68ch] gap-7 md:col-span-2">
        <p className="text-lg">
          Chatterly is not end-to-end encrypted. Whoever runs it can read the messages in its
          database, so do not use it for passwords or secrets.
        </p>
        <div>
          <h3 className="text-lg font-bold">What is protected</h3>
          <p className="mt-1">
            Messages and files are encrypted on their way between your browser and the server.
            Messages are stored with MongoDB Atlas, photos, files and voice messages with
            Cloudinary. Your password is stored only as a hash, which cannot be turned back into the
            password. The location that phones save in photos is removed.
          </p>
        </div>
        <div>
          <h3 className="text-lg font-bold">What other people see</h3>
          <p className="mt-1">
            Anyone with an account can find your name, username, photo and the text about you. Your
            email address is never shown, but someone who already knows it can find you by it.
            Photos, files and voice messages have long, random web addresses, and anyone who is
            given such an address can open the file.
          </p>
          <p className="mt-2">
            GIFs come straight from KLIPY to your browser. KLIPY therefore receives your internet
            address and the words you search for there, and your address again when a chat you open
            has a GIF in it. It is not told your name or what you write.
          </p>
        </div>
        <div>
          <h3 className="text-lg font-bold">What AI reads</h3>
          <p className="mt-1">
            AI is off in every chat until someone in it turns it on, and in groups only an admin
            can. Everyone in the chat sees that it is on. From then on, messages can be sent to
            Google Gemini when someone writes @ai or asks for a summary. Earlier messages, photos,
            files and voice messages stay out.
          </p>
          <p className="mt-2">
            What you write to the AI assistant goes to Google Gemini too, and stays stored until you
            clear that chat. Google may use what it gets to improve its products, and people at
            Google may read it, unless the app tells you otherwise before you start.
          </p>
        </div>
        <div>
          <h3 className="text-lg font-bold">What is missing</h3>
          <p className="mt-1">
            You cannot reset a forgotten password or delete your account yet. Keep your password
            somewhere safe.
          </p>
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  // Most visitors go there next.
  useEffect(() => {
    import('../app/guestPages.js').catch(() => {});
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-5 md:px-8">
      <title>Chatterly, a chat app for the browser</title>
      <header className="flex min-h-16 items-center justify-between">
        <p className="flex items-center gap-2 text-lg font-bold">
          <img src="/favicon.svg" alt="" width="24" height="24" />
          Chatterly
        </p>
        <Link to="/login" className={buttonStyles()}>
          Sign in
        </Link>
      </header>

      <main>
        <div className="flex flex-col gap-5 pt-6 pb-7 md:flex-row md:items-end md:justify-between md:gap-12 md:pt-9">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-bold md:text-3xl">
              Chat with people and groups in your browser
            </h1>
            <p className="mt-3 text-lg">
              Try it before you sign up. These are Priya&rsquo;s and Omar&rsquo;s screens: write on
              one and watch the other.
            </p>
          </div>
          <Link
            to="/register"
            className={buttonStyles({ variant: 'primary', className: 'min-h-11 px-5 text-lg' })}
          >
            Create account
          </Link>
        </div>

        <DemoChat />
        <p className="mt-2 text-sm text-muted">
          Right-click a message to reply, react, edit or delete. On a phone, press and hold it. The
          demo stays in this tab, and nothing you write in it is sent.
        </p>

        <section aria-labelledby="features" className="mt-16 md:mt-24">
          <h2 id="features" className="text-2xl font-bold">
            What you can do
          </h2>
          <dl className="mt-5 divide-y divide-line border-y border-line">
            {FEATURES.map(([name, text]) => (
              <div key={name} className="grid gap-x-12 gap-y-1 py-4 md:grid-cols-3">
                <dt className="text-lg font-bold">{name}</dt>
                <dd className="max-w-[68ch] md:col-span-2">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <Privacy />
      </main>

      <footer className="mt-16 flex flex-col gap-4 border-t border-line py-8 md:mt-24 md:flex-row md:items-center md:justify-between">
        <p className="max-w-[60ch]">
          Chatterly is a portfolio project, built with React, Node, MongoDB, Socket.IO and Google
          Gemini.{' '}
          <a href={REPO} className={link}>
            Read the code on GitHub
          </a>
        </p>
        <Link to="/register" className={buttonStyles({ variant: 'primary' })}>
          Create account
        </Link>
      </footer>
    </div>
  );
}
