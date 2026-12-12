import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';
import { StatusBadge } from './StatusBadge';

describe('common components', () => {
  it('EmptyState renders title and description', () => {
    render(<EmptyState title="No orders yet" description="Your orders will appear here." />);
    expect(screen.getByRole('heading', { name: 'No orders yet' })).toBeInTheDocument();
    expect(screen.getByText('Your orders will appear here.')).toBeInTheDocument();
  });

  it('StatusBadge renders its label', () => {
    render(<StatusBadge label="Delivered" tone="success" />);
    expect(screen.getByText('Delivered')).toBeInTheDocument();
  });
});
