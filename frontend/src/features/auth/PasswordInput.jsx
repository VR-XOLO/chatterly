import { useState } from 'react';
import { Input } from '../../components/Input.jsx';

export function PasswordInput(props) {
  const [isVisible, setVisible] = useState(false);

  return (
    <div>
      <Input
        {...props}
        type={isVisible ? 'text' : 'password'}
        autoCapitalize="none"
        spellCheck={false}
      />
      <label className="mt-2 inline-flex items-center gap-2 pointer-coarse:min-h-11">
        <input
          type="checkbox"
          className="size-4 accent-accent"
          checked={isVisible}
          onChange={(event) => setVisible(event.target.checked)}
        />
        Show password
      </label>
    </div>
  );
}
