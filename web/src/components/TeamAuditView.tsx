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
                ? 'bg-[#151515] text-white'
                : 'border border-[#E6DFD0] bg-[#FCFBF7] text-[#4B4841] hover:bg-white'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            {lang === 'de' ? 'Benutzer & Rechte' : 'Usuarios y Permisos'} ({users.length})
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

        {tab === 'permissions' && isAdmin && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setPermError(null);
                setPermModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DFD0] bg-[#FCFBF7] px-3.5 py-2 text-xs font-semibold text-[#151515] hover:bg-white"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {lang === 'de' ? 'Neue Berechtigung' : 'Nuevo Permiso'}
            </button>
            <button
              onClick={openCreateUser}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#151515] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2A2A2A]"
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
          <div className="overflow-hidden rounded-[22px] border border-[#E8E2D4] bg-[#FCFBF7]">
            <div className="border-b border-[#ECE6D9] px-5 py-3.5 text-xs text-[#66635B]">
              {isAdmin
                ? lang === 'de'
                  ? 'Benutzer anlegen, bearbeiten, löschen und jede Berechtigung (inkl. eigener Berechtigungen) per Klick zuweisen.'
                  : 'Crea, edita o elimina usuarios y asigna cualquier permiso (incluidos permisos personalizados) con un clic.'
                : lang === 'de'
                  ? 'Nur Administratoren (Manuel) können Benutzer und Berechtigungen verwalten.'
                  : 'Solo administradores (Manuel) pueden gestionar usuarios y permisos.'}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#ECE6D9] bg-[#F7F2E7] text-[11px] font-semibold text-[#66635B]">
                  <tr>
                    <th className="px-5 py-3">{lang === 'de' ? 'Benutzer' : 'Usuario'}</th>
                    <th className="px-3 py-3">{lang === 'de' ? 'Sprache' : 'Idioma'}</th>
                    {permissionDefs.map((pd) => (
                      <th key={pd.perm_key} className="px-2.5 py-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <span>{lang === 'de' ? pd.label_de : pd.label_es}</span>
                          {!pd.is_system && isAdmin && (
                            <button
                              onClick={() => handleDeletePermission(pd.perm_key)}
                              title={lang === 'de' ? 'Berechtigung löschen' : 'Eliminar permiso'}
                              className="text-[#8A857A] hover:text-[#B91C1C]"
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
                <tbody className="divide-y divide-[#EFE9DC]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-white">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#151515]">{u.full_name}</span>
                          {u.is_active === false && (
                            <span className="rounded-full bg-[#FCE0D3] px-2 py-0.5 text-[10px] font-semibold text-[#8A2C12]">
                              {lang === 'de' ? 'Inaktiv' : 'Inactivo'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#66635B]">
                          {u.email} · <span className="font-mono-data">{u.role}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <span className="rounded-full bg-[#ECE6D9] px-2.5 py-0.5 font-mono-data text-[11px] font-semibold uppercase text-[#151515]">
                          {u.preferred_language}
                        </span>
                      </td>
                      {permissionDefs.map((pd) => {
                        const enabled = Boolean(u.permissions?.[pd.perm_key]);
                        return (
                          <td key={pd.perm_key} className="px-2.5 py-3.5 text-center">
                            <button
                              type="button"
                              disabled={!isAdmin}
                              onClick={() => togglePerm(u, pd.perm_key)}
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
                      {isAdmin && (
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => openEditUser(u)}
                              title={lang === 'de' ? 'Bearbeiten' : 'Editar'}
                              className="rounded-full p-1.5 text-[#4B4841] hover:bg-[#EFE9DC] hover:text-[#151515]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              disabled={u.id === currentUser.id}
                              onClick={() => handleDeleteUser(u)}
                              title={lang === 'de' ? 'Löschen' : 'Eliminar'}
                              className="rounded-full p-1.5 text-[#66635B] hover:bg-red-50 hover:text-[#B91C1C] disabled:opacity-30"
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

      {/* TAB 3: CSV Import */}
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
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">E-Mail *</span>
              <input
                type="email"
                required
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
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
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">{lang === 'de' ? 'Rolle' : 'Rol'}</span>
              <select
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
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
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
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
                className="h-4 w-4 accent-[#151515]"
              />
              <span className="font-semibold">
                {lang === 'de' ? 'Benutzerkonto aktiv' : 'Cuenta activa'}
              </span>
            </label>
          </div>

          <div className="rounded-2xl border border-[#EFE9DC] bg-white p-3.5">
            <div className="mb-2.5 font-bold text-[#151515]">
              {lang === 'de' ? 'Zugewiesene Berechtigungen' : 'Permisos asignados'}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {permissionDefs.map((pd) => (
                <label
                  key={pd.perm_key}
                  className="flex items-center gap-2 rounded-xl bg-[#FAF7F0] px-3 py-2 cursor-pointer"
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
                    className="h-3.5 w-3.5 accent-[#151515]"
                  />
                  <div>
                    <div className="font-semibold text-[#151515]">
                      {lang === 'de' ? pd.label_de : pd.label_es}
                    </div>
                    <div className="font-mono-data text-[10px] text-[#7A766C]">{pd.perm_key}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {userError && (
            <div className="rounded-2xl bg-[#FCE0D3] px-4 py-2 font-semibold text-[#8A2C12]">
              {userError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="rounded-full border border-[#E6DFD0] px-4 py-1.5 font-semibold text-[#66635B]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#151515] px-5 py-1.5 font-semibold text-white"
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
              className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5 font-mono-data"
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
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              />
            </label>
            <label className="block">
              <span className="font-semibold">Label (Español) *</span>
              <input
                required
                placeholder="ej. Aprobar etiquetas"
                value={permForm.label_es}
                onChange={(e) => setPermForm({ ...permForm, label_es: e.target.value })}
                className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
              />
            </label>
          </div>
          <label className="block">
            <span className="font-semibold">{lang === 'de' ? 'Beschreibung' : 'Descripción'}</span>
            <input
              value={permForm.description}
              onChange={(e) => setPermForm({ ...permForm, description: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#E6DFD0] bg-white px-3 py-1.5"
            />
          </label>

          {permError && (
            <div className="rounded-2xl bg-[#FCE0D3] px-4 py-2 font-semibold text-[#8A2C12]">
              {permError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPermModalOpen(false)}
              className="rounded-full border border-[#E6DFD0] px-4 py-1.5 font-semibold text-[#66635B]"
            >
              {t('action.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#151515] px-5 py-1.5 font-semibold text-white"
            >
              {t('action.save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
