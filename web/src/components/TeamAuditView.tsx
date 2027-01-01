import React, { useState } from 'react';
import {
  Shield,
  History,
  Upload,
  CheckCircle2,
  UserPlus,
  KeyRound,
  Pencil,
  Trash2,
} from 'lucide-react';
import { AuditLogEntry, AuthUser, Language, PermissionDefinition } from '../types';
import { api } from '../api/client';
import { Modal } from './Modal';
import { useI18n } from '../i18n/I18nContext';

interface TeamAuditViewProps {
  users: AuthUser[];
  permissionDefs: PermissionDefinition[];
  auditLogs: AuditLogEntry[];
  currentUser: AuthUser;
  onRefresh: () => void;
}

export const TeamAuditView: React.FC<TeamAuditViewProps> = ({
  users,
  permissionDefs,
  auditLogs,
  currentUser,
  onRefresh,
}) => {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'permissions' | 'audit' | 'import'>('permissions');

  // User Create / Edit Modal State
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [userForm, setUserForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'field_sales',
    preferred_language: 'de' as Language,
    is_active: true,
    permissions: {} as Record<string, boolean>,
  });
  const [userError, setUserError] = useState<string | null>(null);

  // Custom Permission Modal State
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [permForm, setPermForm] = useState({
    perm_key: '',
    label_de: '',
    label_es: '',
    description: '',
  });
  const [permError, setPermError] = useState<string | null>(null);

  // CSV Import State
  const [importEntity, setImportEntity] = useState<'clients' | 'providers'>('clients');
  const [csvText, setCsvText] = useState(
    'name;parent_group;city;gln_code;contact_name;contact_email;rebate_pct\nEDEKA Minden-Hannover;EDEKA Zentrale;Minden;4311501000099;Jan Meyer;j.meyer@edeka-mh.de;4.2',
  );
  const [importResult, setImportResult] = useState<string | null>(null);

  const isAdmin = Boolean(currentUser.permissions?.can_manage_users);

  const togglePerm = async (user: AuthUser, permKey: string) => {
    if (!isAdmin) return;
    await api.patch(`/users/${user.id}/permissions`, {
      permissions: { [permKey]: !Boolean(user.permissions?.[permKey]) },
    });
    onRefresh();
  };

  const openCreateUser = () => {
    setEditingUser(null);
    setUserError(null);
    const defaultPerms: Record<string, boolean> = {};
    permissionDefs.forEach((pd) => {
      defaultPerms[pd.perm_key] = ['can_edit_master_data', 'can_view_own_commissions'].includes(
        pd.perm_key,
      );
    });
    setUserForm({
      full_name: '',
      email: '',
      password: '',
      role: 'field_sales',
      preferred_language: 'de',
      is_active: true,
      permissions: defaultPerms,
    });
    setUserModalOpen(true);
  };

  const openEditUser = (u: AuthUser) => {
    setEditingUser(u);
    setUserError(null);
    const perms: Record<string, boolean> = {};
    permissionDefs.forEach((pd) => {
      perms[pd.perm_key] = Boolean(u.permissions?.[pd.perm_key]);
    });
    setUserForm({
      full_name: u.full_name,
      email: u.email,
      password: '',
      role: u.role,
      preferred_language: u.preferred_language,
      is_active: u.is_active !== false,
      permissions: perms,
    });
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    try {
      if (editingUser) {
        await api.patch(`/users/${editingUser.id}`, {
          full_name: userForm.full_name,
          email: userForm.email,
          role: userForm.role,
          preferred_language: userForm.preferred_language,
          is_active: userForm.is_active,
          permissions: userForm.permissions,
          ...(userForm.password.trim() ? { password: userForm.password.trim() } : {}),
        });
      } else {
        await api.post('/users', {
          full_name: userForm.full_name,
          email: userForm.email,
          password: userForm.password || 'rodriguez2026',
          role: userForm.role,
          preferred_language: userForm.preferred_language,
          is_active: userForm.is_active,
          permissions: userForm.permissions,
        });
      }
      setUserModalOpen(false);
      onRefresh();
    } catch (err: any) {
      setUserError(err?.message || 'Error saving user');
    }
  };

  const handleDeleteUser = async (u: AuthUser) => {
    if (!isAdmin || u.id === currentUser.id) return;
    const msg =
      lang === 'de'
        ? `Benutzer "${u.full_name}" wirklich löschen?`
        : `¿Seguro que deseas eliminar al usuario "${u.full_name}"?`;
    if (!window.confirm(msg)) return;
    await api.delete(`/users/${u.id}`);
    onRefresh();
  };

  const handleCreatePermission = async (e: React.FormEvent) => {
    e.preventDefault();
    setPermError(null);
    try {
      await api.post('/users/permissions', permForm);
      setPermForm({ perm_key: '', label_de: '', label_es: '', description: '' });
      setPermModalOpen(false);
      onRefresh();
    } catch (err: any) {
      setPermError(err?.message || 'Error creating permission');
    }
  };

  const handleDeletePermission = async (key: string) => {
    if (!isAdmin) return;
    await api.delete(`/users/permissions/${key}`);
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
      {/* Top Tabs + Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab('permissions')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
              tab === 'permissions'
                ? 'bg-[#2E8E63] text-white'
                : 'border border-[#DCEEE5] bg-white text-[#4E665C] hover:bg-white'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            {lang === 'de' ? 'Benutzer & Rechte' : 'Usuarios y Permisos'} ({users.length})
          </button>
          <button
            onClick={() => setTab('audit')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
              tab === 'audit'
                ? 'bg-[#2E8E63] text-white'
                : 'border border-[#DCEEE5] bg-white text-[#4E665C] hover:bg-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            {lang === 'de' ? 'Audit-Log' : 'Auditoría'} ({auditLogs.length})
          </button>
          <button
            onClick={() => setTab('import')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
              tab === 'import'
                ? 'bg-[#2E8E63] text-white'
                : 'border border-[#DCEEE5] bg-white text-[#4E665C] hover:bg-white'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            {lang === 'de' ? 'Excel / CSV Import' : 'Importación CSV / Excel'}
          </button>
        </div>

        {tab === 'permissions' && isAdmin && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setPermError(null);
                setPermModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCEEE5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2E26] hover:bg-white"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {lang === 'de' ? 'Neue Berechtigung' : 'Nuevo Permiso'}
            </button>
            <button
              onClick={openCreateUser}
              className="rg-primary inline-flex items-center gap-1.5 px-4 py-2"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {lang === 'de' ? 'Neuer Benutzer' : 'Nuevo Usuario'}
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: Users CRUD + Dynamic Permissions Matrix */}
      {tab === 'permissions' && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-[22px] border border-[#DCEEE5] bg-white">
            <div className="border-b border-[#E6F3EC] px-5 py-3.5 text-xs text-[#667D73]">
              {isAdmin
                ? lang === 'de'
                  ? 'Benutzer anlegen, bearbeiten, löschen und jede Berechtigung (inkl. eigener Berechtigungen) per Klick zuweisen.'
                  : 'Crea, edita o elimina usuarios y asigna cualquier permiso (incluidos permisos personalizados) con un clic.'
                : lang === 'de'
                  ? 'Nur Administratoren (Manuel) können Benutzer und Berechtigungen verwalten.'
                  : 'Solo administradores (Manuel) pueden gestionar usuarios y permisos.'}
            </div>
            <div className="permissions-panel">
              <table className="permissions-table w-full text-left text-xs">
                <thead className="border-b border-[#E6F3EC] bg-[#F3FBF7] text-[11px] font-semibold text-[#667D73]">
                  <tr>
                    <th className="px-5 py-3">{lang === 'de' ? 'Benutzer' : 'Usuario'}</th>
                    <th className="px-3 py-3">{lang === 'de' ? 'Sprache' : 'Idioma'}</th>
                    {permissionDefs.map((pd) => (
                      <th data-custom={!pd.is_system && isAdmin} key={pd.perm_key} className="px-2.5 py-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <span>{lang === 'de' ? pd.label_de : pd.label_es}</span>
                          {!pd.is_system && isAdmin && (
                            <button
                              onClick={() => handleDeletePermission(pd.perm_key)}
                              title={lang === 'de' ? 'Berechtigung löschen' : 'Eliminar permiso'}
                              className="text-[#7B9388] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                    {isAdmin && (
                      <th className="px-4 py-3 text-right">
                        {lang === 'de' ? 'Aktionen' : 'Acciones'}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6F3EC]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-white">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#1C2E26]">{u.full_name}</span>
                          {u.is_active === false && (
                            <span className="rounded-full bg-[#FDECE9] px-2 py-0.5 text-[10px] font-semibold text-[#A83B2E]">
                              {lang === 'de' ? 'Inaktiv' : 'Inactivo'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#667D73]">
                          {u.email} · <span className="font-mono-data">{u.role}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <span className="rounded-full bg-[#E7F6EE] px-2.5 py-0.5 font-mono-data text-[11px] font-semibold uppercase text-[#1C2E26]">
                          {u.preferred_language}
                        </span>
                      </td>
                      {permissionDefs.map((pd) => {
                        const enabled = Boolean(u.permissions?.[pd.perm_key]);
                        return (
                          <td key={pd.perm_key} className="px-2.5 py-3.5 text-center">
                            <button
                              type="button"
                              aria-label={`${u.full_name} · ${lang === 'de' ? pd.label_de : pd.label_es}`}
                              aria-pressed={enabled}
                              disabled={!isAdmin}
                              onClick={() => togglePerm(u, pd.perm_key)}
                              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                                enabled
                                  ? 'bg-[#DFF4EA] text-[#1E6B48]'
                                  : 'bg-[#FDECE9]/70 text-[#A83B2E]'
                              }`}
                            >
                              {enabled ? '✓' : '—'}
                            </button>
                          </td>
                        );
                      })}
                      {isAdmin && (
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => openEditUser(u)}
                              title={lang === 'de' ? 'Bearbeiten' : 'Editar'}
                              className="rounded-full p-1.5 text-[#4E665C] hover:bg-[#E3F5EC] hover:text-[#1C2E26]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              disabled={u.id === currentUser.id}
                              onClick={() => handleDeleteUser(u)}
                              title={lang === 'de' ? 'Löschen' : 'Eliminar'}
                              className="rounded-full p-1.5 text-[#667D73] hover:bg-red-50 hover:text-[#B91C1C] disabled:opacity-30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Audit Log */}
      {tab === 'audit' && (
        <div className="overflow-hidden rounded-[22px] border border-[#DCEEE5] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6F3EC] bg-[#F3FBF7] text-[11px] font-semibold text-[#667D73]">
                <tr>
                  <th className="px-5 py-3">{lang === 'de' ? 'Zeitpunkt' : 'Fecha / Hora'}</th>
                  <th className="px-3 py-3">{lang === 'de' ? 'Benutzer' : 'Usuario'}</th>
                  <th className="px-3 py-3">{lang === 'de' ? 'Aktion' : 'Acción'}</th>
                  <th className="px-5 py-3">{lang === 'de' ? 'Beschreibung' : 'Detalle'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6F3EC]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-white">
                    <td className="px-5 py-3 font-mono-data text-[11px] text-[#667D73]">
                      {log.created_at}
                    </td>
                    <td className="px-3 py-3 font-semibold text-[#1C2E26]">
                      {log.user_name}
                    </td>
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-[#DFF4EA] px-2.5 py-0.5 font-mono-data text-[10px] font-semibold text-[#1E6B48]">
                        {log.entity_type} · {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-[#4E665C]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CSV Import */}
      {tab === 'import' && (
        <form
          onSubmit={handleImport}
          className="space-y-4 rounded-[22px] border border-[#DCEEE5] bg-white p-6 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#1C2E26]">
                {lang === 'de'
                  ? 'Stammdaten per CSV / Excel-Export importieren'
                  : 'Importar datos maestros desde CSV / Excel'}
              </h3>
              <p className="mt-0.5 text-[#667D73]">
                {lang === 'de'
                  ? 'Unterstützt Semikolon (;) und Komma (,) getrenntes CSV direkt aus Excel.'
                  : 'Compatible con CSV separado por punto y coma (;) o coma (,) desde Excel.'}
              </p>
            </div>
            <select
              value={importEntity}
              onChange={(e) => setImportEntity(e.target.value as 'clients' | 'providers')}
              className="rounded-full border border-[#DCEEE5] bg-white px-4 py-1.5 font-semibold"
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
            className="w-full rounded-2xl border border-[#DCEEE5] bg-white p-4 font-mono-data text-[11px] focus:border-[#2E8E63] focus:outline-none"
          />

          {importResult && (
            <div className="flex items-center gap-2 rounded-2xl bg-[#DFF4EA] px-4 py-2.5 font-semibold text-[#1E6B48]">
              <CheckCircle2 className="h-4 w-4" />
              {importResult}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="rg-primary px-5 py-2"
            >
              {lang === 'de' ? 'Jetzt importieren' : 'Importar ahora'}
            </button>
          </div>
        </form>
      )}

      {/* Create / Edit User Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={
          editingUser
            ? lang === 'de'
              ? `Benutzer bearbeiten · ${editingUser.full_name}`
              : `Editar usuario · ${editingUser.full_name}`
            : lang === 'de'
              ? 'Neuen Benutzer anlegen'
              : 'Crear Nuevo Usuario'
        }
      >
        <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold">{lang === 'de' ? 'Vollständiger Name *' : 'Nombre completo *'}</span>
              <input
                required
                value={userForm.full_name}
                onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">E-Mail *</span>
              <input
                type="email"
                required
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">
                {editingUser
                  ? lang === 'de'
                    ? 'Neues Passwort (optional)'
                    : 'Nueva contraseña (opcional)'
                  : lang === 'de'
                    ? 'Passwort *'
                    : 'Contraseña *'}
              </span>
              <input
                type="password"
                required={!editingUser}
                placeholder={editingUser ? 'Leer lassen um beizubehalten' : 'rodriguez2026'}
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">{lang === 'de' ? 'Rolle' : 'Rol'}</span>
              <select
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                <option value="admin">Admin</option>
                <option value="commercial_admin">Commercial Admin / Backoffice</option>
                <option value="field_sales">Field Sales / Außendienst</option>
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">{lang === 'de' ? 'Standardsprache' : 'Idioma predeterminado'}</span>
              <select
                value={userForm.preferred_language}
                onChange={(e) =>
                  setUserForm({ ...userForm, preferred_language: e.target.value as Language })
                }
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              >
                <option value="de">Deutsch (DE)</option>
                <option value="es">Español (ES)</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5">
              <input
                type="checkbox"
                checked={userForm.is_active}
                onChange={(e) => setUserForm({ ...userForm, is_active: e.target.checked })}
                className="h-4 w-4 accent-[#1C2E26]"
              />
              <span className="font-semibold">
                {lang === 'de' ? 'Benutzerkonto aktiv' : 'Cuenta activa'}
              </span>
            </label>
          </div>

          <div className="rounded-2xl border border-[#E6F3EC] bg-white p-3.5">
            <div className="mb-2.5 font-bold text-[#1C2E26]">
              {lang === 'de' ? 'Zugewiesene Berechtigungen' : 'Permisos asignados'}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {permissionDefs.map((pd) => (
                <label
                  key={pd.perm_key}
                  className="flex items-center gap-2 rounded-xl bg-[#F8FDFB] px-3 py-2 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(userForm.permissions[pd.perm_key])}
                    onChange={(e) =>
                      setUserForm({
                        ...userForm,
                        permissions: {
                          ...userForm.permissions,
                          [pd.perm_key]: e.target.checked,
                        },
                      })
                    }
                    className="h-3.5 w-3.5 accent-[#1C2E26]"
                  />
                  <div>
                    <div className="font-semibold text-[#1C2E26]">
                      {lang === 'de' ? pd.label_de : pd.label_es}
                    </div>
                    <div className="font-mono-data text-[10px] text-[#667D73]">{pd.perm_key}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {userError && (
            <div className="rounded-2xl bg-[#FDECE9] px-4 py-2 font-semibold text-[#A83B2E]">
              {userError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="rounded-full border border-[#DCEEE5] px-4 py-1.5 font-semibold text-[#667D73]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#2E8E63] px-5 py-1.5 font-semibold text-white"
            >
              {t('action.save')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Custom Permission Modal */}
      <Modal
        open={permModalOpen}
        onClose={() => setPermModalOpen(false)}
        title={lang === 'de' ? 'Neue Berechtigung erstellen' : 'Crear Nuevo Permiso'}
        subtitle={
          lang === 'de'
            ? 'Erscheint sofort in der Matrix und kann beliebigen Benutzern zugewiesen werden.'
            : 'Aparece de inmediato en la matriz y puede asignarse a cualquier usuario.'
        }
      >
        <form onSubmit={handleCreatePermission} className="space-y-3 text-xs">
          <label className="block">
            <span className="font-semibold">Key (slug) *</span>
            <input
              required
              placeholder="e.g. can_approve_labels"
              value={permForm.perm_key}
              onChange={(e) => setPermForm({ ...permForm, perm_key: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5 font-mono-data"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold">Label (Deutsch) *</span>
              <input
                required
                placeholder="z. B. Etiketten freigeben"
                value={permForm.label_de}
                onChange={(e) => setPermForm({ ...permForm, label_de: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Label (Español) *</span>
              <input
                required
                placeholder="ej. Aprobar etiquetas"
                value={permForm.label_es}
                onChange={(e) => setPermForm({ ...permForm, label_es: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
              />
            </label>
          </div>
          <label className="block">
            <span className="font-semibold">{lang === 'de' ? 'Beschreibung' : 'Descripción'}</span>
            <input
              value={permForm.description}
              onChange={(e) => setPermForm({ ...permForm, description: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#DCEEE5] bg-white px-3 py-1.5"
            />
          </label>

          {permError && (
            <div className="rounded-2xl bg-[#FDECE9] px-4 py-2 font-semibold text-[#A83B2E]">
              {permError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPermModalOpen(false)}
              className="rounded-full border border-[#DCEEE5] px-4 py-1.5 font-semibold text-[#667D73]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#2E8E63] px-5 py-1.5 font-semibold text-white"
            >
              {t('action.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
