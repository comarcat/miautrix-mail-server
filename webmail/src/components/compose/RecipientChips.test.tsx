import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecipientChips } from './RecipientChips';
import { isValidAddress, splitAddresses } from './recipients';

describe('recipient chips', () => {
  it('splits pasted address lists and flags invalid addresses', () => {
    expect(splitAddresses('a@example.com, b@example.com;bad')).toEqual(['a@example.com', 'b@example.com', 'bad']);
    expect(isValidAddress('a@example.com')).toBe(true);
    expect(isValidAddress('bad')).toBe(false);
  });
  it('commits addresses with Enter and removes the last chip with Backspace', () => {
    const onChange = vi.fn();
    render(<RecipientChips label="To" value="first@example.com" contacts={[]} onChange={onChange} onContacts={() => {}} onDirty={() => {}} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'second@example.com' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith('first@example.com, second@example.com');
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(onChange).toHaveBeenLastCalledWith('');
  });
});
