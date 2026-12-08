import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiUrl, type PublicMediaItem } from '../lib/api'
import { formatThaiDate } from '../lib/format'

type MediaCardProps = {
  item: PublicMediaItem
}

export default function MediaCard({ item }: MediaCardProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const showCover = item.cover_image_id !== null && !imgFailed

  return (
    <article className="group flex flex-col overflow-hidden rounded-[16px] border border-border bg-white transition-colors hover:border-primary">
      <Link
        to={`/media/${item.slug}`}
        className="flex flex-1 flex-col focus-visible:outline-offset-[-3px]"
      >
        <div className="aspect-[4/3] w-full overflow-hidden border-b border-border bg-sky-soft">
          {showCover ? (
            <img
              src={apiUrl(`images/${item.cover_image_id}`)}
              alt=""
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-sky-soft p-5 text-center">
              <span className="font-heading text-[18px] font-semibold text-navy">
                {item.subject_name}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {item.grades.map((grade) => (
              <span
                key={grade.id}
                className="inline-block rounded-full bg-sky-soft px-2.5 py-0.5 text-[14px] font-medium text-navy"
              >
                {grade.short_name}
              </span>
            ))}
            <span className="inline-block rounded-full border border-border bg-white px-2.5 py-0.5 text-[14px] font-medium text-ink-muted">
              {item.subject_name}
            </span>
          </div>

          <h3 className="mt-2.5 line-clamp-2 font-heading text-[17px] leading-[1.45] font-semibold text-navy transition-colors group-hover:text-primary">
            {item.title}
          </h3>

          <p className="mt-auto pt-3 text-[14px] text-ink-muted">
            ปรับปรุงเมื่อ {formatThaiDate(item.updated_at)}
          </p>
        </div>
      </Link>
    </article>
  )
}
