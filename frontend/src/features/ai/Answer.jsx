import { isValidElement, memo } from 'react';
import Markdown from 'react-markdown';
import { useDispatch } from 'react-redux';
import remarkGfm from 'remark-gfm';
import { Button } from '../../components/Button.jsx';
import { copyText } from '../toast/copyText.js';

function CodeBlock({ children }) {
  const dispatch = useDispatch();
  const { className = '', children: code } = isValidElement(children) ? children.props : {};
  const text = String(code ?? '').replace(/\n$/, '');
  const language = /language-(\S+)/.exec(className)?.[1] ?? 'Code';
  return (
    <div className="overflow-hidden rounded-md border border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line pl-3 text-sm text-muted">
        {language}
        <Button variant="ghost" onClick={() => dispatch(copyText(text, 'Code copied'))}>
          Copy code
        </Button>
      </div>
      {/* Focusable, so that long lines can be scrolled with the keyboard. */}
      <pre
        tabIndex={0}
        role="group"
        aria-label={`${language} block`}
        className="overflow-x-auto p-3 font-mono text-sm -outline-offset-2"
      >
        <code>{text}</code>
      </pre>
    </div>
  );
}

/** Someone can trick the AI into a misleading link, so it says where it goes if its text does not. */
const hostOf = (address) => (URL.canParse(address) ? new URL(address).host : '');
function hostToShow(href, children) {
  const host = hostOf(href);
  return host === hostOf([children].flat().join('')) ? null : host;
}

const Heading = ({ children }) => <h2 className="pt-1 font-bold">{children}</h2>;
const cell = 'border border-line px-2 py-1 text-left align-top';

const components = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className="list-decimal space-y-1 pl-6">
      {children}
    </ol>
  ),
  a: ({ href, children }) => (
    <>
      <a href={href} target="_blank" rel="noopener noreferrer" className="text-link underline">
        {children}
      </a>
      {hostToShow(href, children) && (
        <span className="text-muted"> ({hostToShow(href, children)})</span>
      )}
    </>
  ),
  // An address in an answer must not make the browser load anything by itself.
  img: ({ alt }) => alt,
  blockquote: ({ children }) => (
    <blockquote className="rounded-md bg-panel px-3 py-2 text-muted">{children}</blockquote>
  ),
  hr: () => <hr className="border-line" />,
  pre: CodeBlock,
  code: ({ children }) => (
    <code className="rounded-sm bg-panel px-1 font-mono text-[0.9em]">{children}</code>
  ),
  table: ({ children }) => (
    <div tabIndex={0} role="group" aria-label="Table" className="overflow-x-auto">
      <table className="border-collapse">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className={`${cell} bg-panel font-semibold`}>{children}</th>,
  td: ({ children }) => <td className={cell}>{children}</td>,
};
const plugins = [remarkGfm];

/** The Markdown of an answer. HTML in it is shown as text, never run. */
export const Answer = memo(function Answer({ text }) {
  return (
    <div className="space-y-3 wrap-anywhere">
      <Markdown remarkPlugins={plugins} components={components}>
        {text}
      </Markdown>
    </div>
  );
});
