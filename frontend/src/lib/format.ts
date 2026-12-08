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
