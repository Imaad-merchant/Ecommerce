'use client';

import { useState } from 'react';
import { Plus, Mail, MoreHorizontal, Shield, User } from 'lucide-react';
import { cn } from '@/lib/utils';

const members = [
  { name: 'Imaad Merchant', email: 'imaad@acmecommerce.com', role: 'Owner', avatar: 'IM' },
  { name: 'Sarah Chen', email: 'sarah@acmecommerce.com', role: 'Admin', avatar: 'SC' },
  { name: 'Mike Torres', email: 'mike@acmecommerce.com', role: 'Member', avatar: 'MT' },
  { name: 'Lisa Park', email: 'lisa@acmecommerce.com', role: 'Member', avatar: 'LP' },
];

const roleStyles: Record<string, string> = {
  Owner: 'bg-brand-100 text-brand-700',
  Admin: 'bg-amber-100 text-amber-700',
  Member: 'bg-surface-100 text-surface-800',
};

export default function WorkspacePage() {
  const [name, setName] = useState('Acme Commerce');
  const [timezone, setTimezone] = useState('America/New_York');
  const [inviteEmail, setInviteEmail] = useState('');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">Workspace Settings</h2>
        <p className="mt-1 text-sm text-surface-800/60">
          Manage your workspace, timezone, and team members
        </p>
      </div>

      {/* Workspace Info */}
      <div className="card space-y-4">
        <h3 className="text-sm font-semibold text-surface-900">General</h3>
        <div>
          <label className="label">Workspace Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input mt-1"
          />
        </div>
        <div>
          <label className="label">Timezone</label>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="input mt-1"
          >
            <option value="America/New_York">Eastern Time (ET)</option>
            <option value="America/Chicago">Central Time (CT)</option>
            <option value="America/Denver">Mountain Time (MT)</option>
            <option value="America/Los_Angeles">Pacific Time (PT)</option>
            <option value="Europe/London">London (GMT)</option>
            <option value="Europe/Berlin">Berlin (CET)</option>
            <option value="Asia/Tokyo">Tokyo (JST)</option>
          </select>
        </div>
        <button className="btn-primary">Save Changes</button>
      </div>

      {/* Team Members */}
      <div className="card">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-surface-900">Team Members</h3>
          <span className="text-xs text-surface-800/40">{members.length} members</span>
        </div>

        <div className="mt-4 space-y-3">
          {members.map((m) => (
            <div key={m.email} className="flex items-center justify-between rounded-lg border border-surface-200 p-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-purple-600">
                  <span className="text-xs font-bold text-white">{m.avatar}</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-surface-900">{m.name}</p>
                  <p className="text-xs text-surface-800/50">{m.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', roleStyles[m.role])}>
                  {m.role}
                </span>
                <button className="rounded p-1 text-surface-800/40 hover:bg-surface-50 hover:text-surface-900">
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Invite */}
        <div className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-800/40" />
            <input
              type="email"
              placeholder="colleague@company.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="input pl-10"
            />
          </div>
          <button className="btn-primary gap-2">
            <Plus className="h-4 w-4" />
            Invite
          </button>
        </div>
      </div>
    </div>
  );
}
