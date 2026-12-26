const list = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

/**
 * Writes out what happened in a chat, from the reader's side. "You" comes first, as in
 * "Omar added you and Lena".
 */
export function systemText({ senderId, system }, { myId, nameOf }) {
  const actor = senderId === myId ? 'You' : nameOf(senderId);
  const others = system.userIds.filter((id) => id !== myId).map(nameOf);
  const isAboutMe = others.length < system.userIds.length;
  const people = list.format(isAboutMe ? ['you', ...others] : others);
  const isSelf = system.userIds.length === 1 && system.userIds[0] === senderId;

  switch (system.event) {
    case 'created':
      return `${actor} created the group "${system.name}"`;
    case 'renamed':
      return `${actor} renamed the group to "${system.name}"`;
    case 'description':
      return `${actor} changed the description`;
    case 'photo':
      return `${actor} changed the group photo`;
    case 'photoRemoved':
      return `${actor} removed the group photo`;
    case 'added':
      return `${actor} added ${people}`;
    case 'removed':
      return `${actor} removed ${people}`;
    case 'left':
      return `${actor} left`;
    case 'promoted':
      return `${actor} made ${people} an admin`;
    case 'demoted':
      return isSelf ? `${actor} stepped down as admin` : `${actor} removed ${people} as admin`;
    case 'inherited':
      return isAboutMe ? 'You are now an admin' : `${people} is now an admin`;
    case 'aiOn':
      return `${actor} turned on AI. It can read messages from here on`;
    case 'aiOff':
      return `${actor} turned off AI. It cannot read messages from here on`;
    default:
      // From a newer version of the server.
      return `${actor} changed the chat`;
  }
}
