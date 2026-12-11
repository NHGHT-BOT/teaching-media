const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const

/**
 * แปลงวันที่ SQL (YYYY-MM-DD HH:MM:SS) หรือ ISO เป็นวันที่ภาษาไทยแบบย่อ พ.ศ. เช่น "8 ธ.ค. 2569"
 */
export function formatThaiDate(dateTimeStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateTimeStr.trim())
  if (!match) return dateTimeStr
  const year = Number(match[1])
  const monthIdx = Number(match[2]) - 1
  const day = Number(match[3])
  const month = THAI_SHORT_MONTHS[monthIdx]
  if (!month || !Number.isFinite(year) || !Number.isFinite(day)) {
    return dateTimeStr
  }
  return `${day} ${month} ${year + 543}`
}

/**
 * แปลงวันเวลา SQL (YYYY-MM-DD HH:MM:SS) หรือ ISO เป็นวันเวลาภาษาไทยแบบย่อ พ.ศ. เช่น "8 ธ.ค. 2569 13:05 น."
 */
export function formatThaiDateTime(dateTimeStr: string): string {
  const trimmed = dateTimeStr.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(trimmed)
  if (!match) return dateTimeStr
  const datePart = formatThaiDate(`${match[1]}-${match[2]}-${match[3]}`)
  if (match[4] && match[5]) {
    return `${datePart} ${match[4]}:${match[5]} น.`
  }
  return datePart
}

/**
 * จัดรูปแบบตัวเลขให้มีเครื่องหมายคั่นหลักพันตามมาตรฐานภาษาไทย
 */
export function formatNumber(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString('th-TH') : '0'
}

/**
 * คืนพยัญชนะตัวแรกของชื่อกลุ่มสาระ (ข้ามสระนำภาษาไทย เช่น เ แ โ ใ ไ)
 */
export function getSubjectInitial(name: string): string {
  const trimmed = name.trim()
  if (trimmed === '') return 'ส'
  const thaiConsonant = /[ก-ฮ]/u.exec(trimmed)
  if (thaiConsonant) return thaiConsonant[0]
  const ascii = /[A-Za-z0-9]/.exec(trimmed)
  if (ascii) return ascii[0].toUpperCase()
  return Array.from(trimmed)[0] ?? 'ส'
}

/**
 * แปลงขนาดไฟล์เป็นหน่วยอ่านง่าย (MB / KB)
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '1 KB'
  if (bytes >= 1048576) {
    return `${(bytes / 1048576).toFixed(1)} MB`
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

const MIME_TO_LABEL: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'application/zip': 'ZIP',
  'application/x-zip-compressed': 'ZIP',
  'text/html': 'HTML',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
}

/**
 * แสดงชนิดไฟล์ตัวพิมพ์ใหญ่จากนามสกุลหรือ MIME type เช่น PDF, DOCX, PPTX, HTML
 */
export function getFileTypeLabel(originalName: string, mimeType?: string): string {
  const trimmed = originalName.trim()
  const dotIdx = trimmed.lastIndexOf('.')
  if (dotIdx > 0 && dotIdx < trimmed.length - 1) {
    const ext = trimmed.slice(dotIdx + 1).trim().toUpperCase()
    if (/^[A-Z0-9]{1,8}$/.test(ext)) {
      return ext === 'JPEG' ? 'JPG' : ext
    }
  }
  if (mimeType) {
    const mapped = MIME_TO_LABEL[mimeType.toLowerCase()]
    if (mapped) return mapped
  }
  return 'ไฟล์'
}
