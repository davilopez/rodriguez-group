import React, { useState } from 'react';
import { Shield, History, Upload, CheckCircle2 } from 'lucide-react';
import { AuditLogEntry, AuthUser, UserPermissions } from '../types';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';

interface TeamAuditViewProps {
  users: AuthUser[];
  auditLogs: AuditLogEntry[];
  currentUser: AuthUser;
  onRefresh: () => void;
}

const PERM_KEYS: Array<{
  key: keyof Omit<UserPermissions, 'scope_clients'>;
  labelDe: string;
  labelEs: string;
}> = [
  { key: 'can_manage_users', labelDe: 'Benutzerrechte', labelEs: 'Gestión usuarios' },
  { key: 'can_delete_master_data', labelDe: 'Stammdaten löschen', labelEs: 'Borrar maestros' },
  { key: 'can_view_all_commissions', labelDe: 'Alle Provisionen', labelEs: 'Todas comisiones' },
  { key: 'can_manage_billing', labelDe: 'Rechnungen / LS', labelEs: 'Facturación' },
  { key: 'can_edit_master_data', labelDe: 'Stammdaten pflegen', labelEs: 'Editar maestros' },
];

export const TeamAuditView: React.FC<TeamAuditViewProps> = ({
  users,
  auditLogs,
  currentUser,
  onRefresh,
}) => {
  const { lang } = useI18n();
  const [tab, setTab] = useState<'permissions' | 'audit' | 'import'>('permissions');
  const [importEntity, setImportEntity] = useState<'clients' | 'providers'>('clients');
  const [csvText, setCsvText] = useState(
    'name;parent_group;city;gln_code;contact_name;contact_email;rebate_pct\nEDEKA Minden-Hannover;EDEKA Zentrale;Minden;4311501000099;Jan Meyer;j.meyer@edeka-mh.de;4.2',
  );
  const [importResult, setImportResult] = useState<string | null>(null);

  const isAdmin = currentUser.permissions.can_manage_users;

  const togglePerm = async (
    user: AuthUser,
    key: keyof Omit<UserPermissions, 'scope_clients'>,
  ) => {
    if (!isAdmin) return;
    await api.patch(`/users/${user.id}/permissions`, {
      permissions: { [key]: !user.permissions[key] },
    });
    onRefresh();
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportResult(null);
    const res = await api.post<{ imported: number; entity: string }>(
      `/import/${importEntity}`,
      { csv: csvText },
    );
    setImportResult(
      lang === 'de'
        ? `${res.imported} Einträge erfolgreich importiert.`
        : `${res.imported} registros importados correctamente.`,
    );
    onRefresh();
  };

  return (
    <div className="space-y-5">
      {/* Clarity pill tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setTab('permissions')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'permissions'
              ? 'bg-[#151515] text-white'
              : 'border border-[#E6DFD0] bg-[#FCFBF7] text-[#4B4841] hover:bg-white'
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          {lang === 'de' ? 'Benutzer & Rechte' : 'Usuarios y Permisos'}
        </button>
        <button
          onClick={() => setTab('audit')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'audit'
              ? 'bg-[#151515] text-white'
              : 'border border-[#E6DFD0] bg-[#FCFBF7] text-[#4B4841] hover:bg-white'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          {lang === 'de' ? 'Audit-Log' : 'Auditoría'} ({auditLogs.length})
        </button>
        <button
          onClick={() => setTab('import')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'import'
              ? 'bg-[#151515] text-white'
              : 'border border-[#E6DFD0] bg-[#FCFBF7] text-[#4B4841] hover:bg-white'
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          {lang === 'de' ? 'Excel / CSV Import' : 'Importación CSV / Excel'}
        </button>
      </div>

      {/* TAB 1: RBAC Matrix */}
      {tab === 'permissions' && (
        <div className="overflow-hidden rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7]">
          <div className="border-b border-[#ECE6D9] px-5 py-3.5 text-xs text-[#66635B]">
            {isAdmin
              ? lang === 'de'
                ? 'Als Administrator (Manuel) kannst du jede Berechtigung individuell pro Mitarbeiter umschalten.'
                : 'Como administrador (Manuel), puedes activar o desactivar cada permiso por usuario.'
              : lang === 'de'
                ? 'Nur Manuel (Administrator) kann Benutzerrechte ändern.'
                : 'Solo Manuel (Administrador) puede modificar permisos de usuarios.'}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#ECE6D9] bg-[#F7F2E7] text-[11px] font-semibold text-[#66635B]">
                <tr>
                  <th className="px-5 py-3">{lang === 'de' ? 'Mitarbeiter' : 'Usuario'}</th>
                  <th className="px-3 py-3">{lang === 'de' ? 'Sprache' : 'Idioma'}</th>
                  {PERM_KEYS.map((pk) => (
                    <th key={pk.key} className="px-3 py-3 text-center">
                      {lang === 'de' ? pk.labelDe : pk.labelEs}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE9DC]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-white">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#151515]">{u.full_name}</div>
                      <div className="text-[11px] text-[#66635B]">
                        {u.email} · <span className="font-mono-data">{u.role}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="rounded-full bg-[#ECE6D9] px-2.5 py-0.5 font-mono-data text-[11px] font-semibold uppercase text-[#151515]">
                        {u.preferred_language}
                      </span>
                    </td>
                    {PERM_KEYS.map((pk) => {
                      const enabled = Boolean(u.permissions?.[pk.key]);
                      return (
                        <td key={pk.key} className="px-3 py-3.5 text-center">
                          <button
                            type="button"
                            disabled={!isAdmin}
                            onClick={() => togglePerm(u, pk.key)}
                            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                              enabled
                                ? 'bg-[#D4F0DC] text-[#1B5E34]'
                                : 'bg-[#FCE0D3]/70 text-[#8A2C12]'
                            }`}
                          >
                            {enabled ? '✓' : '—'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Immutable Audit Log */}
      {tab === 'audit' && (
        <div className="overflow-hidden rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#ECE6D9] bg-[#F7F2E7] text-[11px] font-semibold text-[#66635B]">
                <tr>
                  <th className="px-5 py-3">{lang === 'de' ? 'Zeitpunkt' : 'Fecha / Hora'}</th>
                  <th className="px-3 py-3">{lang === 'de' ? 'Benutzer' : 'Usuario'}</th>
                  <th className="px-3 py-3">{lang === 'de' ? 'Aktion' : 'Acción'}</th>
                  <th className="px-5 py-3">{lang === 'de' ? 'Beschreibung' : 'Detalle'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE9DC]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-white">
                    <td className="px-5 py-3 font-mono-data text-[11px] text-[#66635B]">
                      {log.created_at}
                    </td>
                    <td className="px-3 py-3 font-semibold text-[#151515]">
                      {log.user_name}
                    </td>
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-[#E5D6FC] px-2.5 py-0.5 font-mono-data text-[10px] font-semibold text-[#4E2A8E]">
                        {log.entity_type} · {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-[#4B4841]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CSV / Excel Bulk Import */}
      {tab === 'import' && (
        <form
          onSubmit={handleImport}
          className="space-y-4 rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7] p-6 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#151515]">
                {lang === 'de'
                  ? 'Stammdaten per CSV / Excel-Export importieren'
                  : 'Importar datos maestros desde CSV / Excel'}
              </h3>
              <p className="mt-0.5 text-[#66635B]">
                {lang === 'de'
                  ? 'Unterstützt Semikolon (;) und Komma (,) getrenntes CSV direkt aus Excel.'
                  : 'Compatible con CSV separado por punto y coma (;) o coma (,) desde Excel.'}
              </p>
            </div>
            <select
              value={importEntity}
              onChange={(e) => setImportEntity(e.target.value as 'clients' | 'providers')}
              className="rounded-full border border-[#E6DFD0] bg-white px-4 py-1.5 font-semibold"
            >
              <option value="clients">
                {lang === 'de' ? 'Handelskunden (clients)' : 'Clientes (clients)'}
              </option>
              <option value="providers">
                {lang === 'de' ? 'Produzenten (providers)' : 'Proveedores (providers)'}
              </option>
            </select>
          </div>

          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-2xl border border-[#E6DFD0] bg-white p-4 font-mono-data text-[11px] focus:border-[#151515] focus:outline-none"
          />

          {importResult && (
            <div className="flex items-center gap-2 rounded-2xl bg-[#D4F0DC] px-4 py-2.5 font-semibold text-[#1B5E34]">
              <CheckCircle2 className="h-4 w-4" />
              {importResult}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-full bg-[#151515] px-5 py-2 font-semibold text-white hover:bg-[#2A2A2A]"
            >
              {lang === 'de' ? 'Jetzt importieren' : 'Importar ahora'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
