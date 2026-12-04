import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { ApiError, apiRequest, type AdminSubject } from '../lib/api'

type FormMode = { kind: 'closed' } | { kind: 'create' } | { kind: 'edit'; id: number }

export default function AdminSubjectsPage() {
  const { csrfToken, refresh } = useAuth()
  const [items, setItems] = useState<AdminSubject[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [mode, setMode] = useState<FormMode>({ kind: 'closed' })
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [sortOrder, setSortOrder] = useState('1')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [togglingId, setTogglingId] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const handleAuthError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        void refresh()
        return true
      }
      return false
    },
    [refresh],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await apiRequest<{ items: AdminSubject[] }>('admin/subjects')
      setItems(res.items)
    } catch (err) {
      if (handleAuthError(err)) return
      setLoadError(
        err instanceof ApiError ? err.message : 'โหลดรายการกลุ่มสาระไม่สำเร็จ กรุณาลองใหม่',
      )
    } finally {
      setLoading(false)
    }
  }, [handleAuthError])

  useEffect(() => {
    void load()
  }, [load])

  function nextSortOrder(): string {
    if (items.length === 0) return '1'
    const max = items.reduce((acc, item) => Math.max(acc, item.sort_order), 0)
    return String(max + 1)
  }

  function openCreate() {
    setMode({ kind: 'create' })
    setName('')
    setDescription('')
    setSortOrder(nextSortOrder())
    setFormError(null)
    setNotice(null)
    setActionError(null)
  }

  function openEdit(item: AdminSubject) {
    setMode({ kind: 'edit', id: item.id })
    setName(item.name)
    setDescription(item.description ?? '')
    setSortOrder(String(item.sort_order))
    setFormError(null)
    setNotice(null)
    setActionError(null)
  }

  function closeForm() {
    setMode({ kind: 'closed' })
    setFormError(null)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    setNotice(null)

    const trimmedName = name.trim()
    if (trimmedName === '' || trimmedName.length > 150) {
      setFormError('กรุณากรอกชื่อกลุ่มสาระ (1–150 ตัวอักษร)')
      return
    }
    const parsedOrder = Number(sortOrder)
    if (!Number.isInteger(parsedOrder) || parsedOrder < -99999 || parsedOrder > 99999) {
      setFormError('ลำดับการแสดงผลต้องเป็นจำนวนเต็มระหว่าง -99999 ถึง 99999')
      return
    }

    const payload = {
      name: trimmedName,
      description: description.trim() === '' ? null : description.trim(),
      sort_order: parsedOrder,
    }

    setSaving(true)
    try {
      if (mode.kind === 'create') {
        await apiRequest<{ item: AdminSubject }>('admin/subjects', {
          method: 'POST',
          body: payload,
          csrfToken,
        })
        setNotice(`เพิ่มกลุ่มสาระ "${trimmedName}" เรียบร้อยแล้ว`)
      } else if (mode.kind === 'edit') {
        await apiRequest<{ item: AdminSubject }>(`admin/subjects/${mode.id}`, {
          method: 'PATCH',
          body: payload,
          csrfToken,
        })
        setNotice(`บันทึกการแก้ไขกลุ่มสาระ "${trimmedName}" เรียบร้อยแล้ว`)
      }
      setMode({ kind: 'closed' })
      await load()
    } catch (err) {
      if (handleAuthError(err)) return
      setFormError(err instanceof ApiError ? err.message : 'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่')
    } finally {
      setSaving(false)
    }
  }

  async function onToggleActive(item: AdminSubject) {
    setActionError(null)
    setNotice(null)
    setTogglingId(item.id)
    try {
      const nextActive = !item.is_active
      await apiRequest<{ item: AdminSubject }>(`admin/subjects/${item.id}`, {
        method: 'PATCH',
        body: { is_active: nextActive },
        csrfToken,
      })
      setNotice(
        nextActive
          ? `เปิดใช้งานกลุ่มสาระ "${item.name}" แล้ว`
          : `ซ่อนกลุ่มสาระ "${item.name}" แล้ว`,
      )
      await load()
    } catch (err) {
      if (handleAuthError(err)) return
      setActionError(
        err instanceof ApiError ? err.message : 'เปลี่ยนสถานะกลุ่มสาระไม่สำเร็จ กรุณาลองใหม่',
      )
    } finally {
      setTogglingId(null)
    }
  }

  const inputCls =
    'mt-1 block min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3 text-ink'

  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-navy sm:text-[36px]">
            จัดการกลุ่มสาระการเรียนรู้
          </h1>
          <p className="mt-1 text-ink-muted">
            การซ่อนหมวดหมู่จะไม่ลบข้อมูลหรือสถิติเดิม และสามารถเปิดใช้งานกลับมาได้ทุกเมื่อ
          </p>
        </div>
        {mode.kind === 'closed' && (
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover"
          >
            + เพิ่มกลุ่มสาระ
          </button>
        )}
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 rounded-[14px] border border-border bg-sky-soft px-4 py-3 text-navy"
        >
          {notice}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="mt-4 rounded-[14px] border border-danger bg-white px-4 py-3 font-medium text-danger"
        >
          {actionError}
        </div>
      )}

      {mode.kind !== 'closed' && (
        <form
          onSubmit={onSubmit}
          noValidate
          className="mt-6 rounded-2xl border border-border bg-white p-6"
        >
          <h2 className="font-heading text-[22px] font-semibold text-navy">
            {mode.kind === 'create' ? 'เพิ่มกลุ่มสาระการเรียนรู้' : 'แก้ไขกลุ่มสาระการเรียนรู้'}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="subject-name" className="font-medium text-ink">
                ชื่อกลุ่มสาระ <span className="text-danger">*</span>
              </label>
              <input
                id="subject-name"
                type="text"
                required
                maxLength={150}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="subject-description" className="font-medium text-ink">
                คำอธิบาย (ไม่บังคับ)
              </label>
              <textarea
                id="subject-description"
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 block min-h-[88px] w-full rounded-[10px] border border-input-border bg-white p-3 text-ink"
              />
            </div>

            <div>
              <label htmlFor="subject-sort-order" className="font-medium text-ink">
                ลำดับการแสดงผล
              </label>
              <input
                id="subject-sort-order"
                type="number"
                step={1}
                min={-99999}
                max={99999}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="mt-4 font-medium text-danger">
              {formError}
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover disabled:opacity-60"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              className="min-h-[44px] rounded-[10px] border border-input-border bg-white px-5 font-medium text-ink hover:bg-sky-soft disabled:opacity-60"
            >
              ยกเลิก
            </button>
          </div>
        </form>
      )}

      <div className="mt-6 rounded-2xl border border-border bg-white">
        {loading && (
          <p className="p-6 text-ink" aria-live="polite">
            กำลังโหลดรายการกลุ่มสาระ...
          </p>
        )}

        {!loading && loadError && (
          <div className="p-6" role="alert">
            <p className="font-medium text-danger">{loadError}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 min-h-[44px] rounded-[10px] bg-primary px-4 font-medium text-white hover:bg-primary-hover"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        )}

        {!loading && !loadError && items.length === 0 && (
          <p className="p-6 text-ink-muted">ยังไม่มีข้อมูลกลุ่มสาระการเรียนรู้</p>
        )}

        {!loading && !loadError && items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-sky-soft text-navy">
                  <th className="px-4 py-3 font-semibold">ลำดับ</th>
                  <th className="px-4 py-3 font-semibold">ชื่อกลุ่มสาระ</th>
                  <th className="px-4 py-3 font-semibold">จำนวนสื่อ</th>
                  <th className="px-4 py-3 font-semibold">สถานะ</th>
                  <th className="px-4 py-3 font-semibold">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-border last:border-b-0">
                    <td className="px-4 py-3 align-top text-ink">{item.sort_order}</td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-ink">{item.name}</div>
                      {item.description && (
                        <div className="mt-1 text-[15px] text-ink-muted">{item.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top text-ink">{item.media_count}</td>
                    <td className="px-4 py-3 align-top">
                      {item.is_active ? (
                        <span className="inline-block rounded-full border border-border bg-sky-soft px-3 py-1 text-[14px] font-medium text-navy">
                          เปิดใช้งาน
                        </span>
                      ) : (
                        <span className="inline-block rounded-full border border-input-border bg-white px-3 py-1 text-[14px] font-medium text-ink-muted">
                          ซ่อนอยู่
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="min-h-[44px] rounded-[10px] border border-primary bg-white px-4 font-medium text-primary hover:bg-sky-soft"
                        >
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={() => void onToggleActive(item)}
                          disabled={togglingId === item.id}
                          className="min-h-[44px] rounded-[10px] border border-input-border bg-white px-4 font-medium text-ink hover:bg-sky-soft disabled:opacity-60"
                        >
                          {togglingId === item.id
                            ? 'กำลังบันทึก...'
                            : item.is_active
                              ? 'ซ่อน'
                              : 'เปิดใช้งาน'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
