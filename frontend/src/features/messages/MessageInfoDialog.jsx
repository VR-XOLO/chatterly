import { Dialog } from '../../components/Dialog.jsx';
import { summarize } from '../../lib/files.js';
import { useGetReceiptsQuery } from '../groups/groupsApi.js';
import { PersonSummary } from '../people/PersonSummary.jsx';

const SECTIONS = [
  { key: 'read', title: 'Read by' },
  { key: 'delivered', title: 'Delivered to' },
  { key: 'sent', title: 'Not delivered yet' },
];

/** Who has received and read one of my messages. */
export function MessageInfoDialog({ message, onClose }) {
  // Only shown for a moment, so asking again is simpler than following every position.
  const { data, error } = useGetReceiptsQuery(message.id, { pollingInterval: 4_000 });
  return (
    <Dialog open onClose={onClose} title="Message info">
      <p className="line-clamp-3 rounded-md bg-panel px-2.5 py-1.5 wrap-anywhere">
        {summarize(message)}
      </p>
      {!data && <p className="mt-4 text-muted">{error ? error.message : 'Loading'}</p>}
      <div className="max-h-96 overflow-y-auto">
        {data &&
          SECTIONS.filter(({ key }) => data[key].length > 0).map(({ key, title }) => (
            <section key={key} className="mt-4">
              <h3 className="font-semibold">{title}</h3>
              <ul className="mt-1 divide-y divide-line">
                {data[key].map((person) => (
                  <li key={person.id} className="py-2">
                    <PersonSummary person={person} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </Dialog>
  );
}
