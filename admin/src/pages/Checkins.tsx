import { useEffect, useState } from 'react'
import { Alert, Button, InputNumber, Pagination, Table, Tag, message } from 'antd'
import type { TableProps } from 'antd'
import dayjs from 'dayjs'
import { adminListCheckins } from '../api'
import { MOOD_LABEL } from '../types'
import type { AdminCheckInOut, Mood } from '../types'

const DEFAULT_PAGE_SIZE = 10

const MOOD_COLOR: Record<Mood, string> = {
  great: 'green',
  good: 'blue',
  normal: 'default',
  bad: 'red',
}

const columns: TableProps<AdminCheckInOut>['columns'] = [
  { title: 'ID', dataIndex: 'id', key: 'id', width: 80 },
  {
    title: '打卡日期',
    dataIndex: 'checkin_date',
    key: 'checkin_date',
    render: (value: string) => dayjs(value).format('YYYY-MM-DD'),
  },
  { title: '用户昵称', dataIndex: 'nickname', key: 'nickname' },
  { title: 'user_id', dataIndex: 'user_id', key: 'user_id' },
  {
    title: '心情',
    dataIndex: 'mood',
    key: 'mood',
    render: (value: Mood) => <Tag color={MOOD_COLOR[value]}>{MOOD_LABEL[value] ?? value}</Tag>,
  },
  {
    title: '体重(kg)',
    dataIndex: 'weight_kg',
    key: 'weight_kg',
    render: (value: number | null) => (value === null ? '—' : value),
  },
  {
    title: '饮食备注',
    dataIndex: 'diet_note',
    key: 'diet_note',
    render: (value: string) => value || '—',
  },
  {
    title: '运动备注',
    dataIndex: 'exercise_note',
    key: 'exercise_note',
    render: (value: string) => value || '—',
  },
]

export default function Checkins() {
  const [items, setItems] = useState<AdminCheckInOut[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [userIdInput, setUserIdInput] = useState<number | null>(null)
  const [userId, setUserId] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    adminListCheckins({
      skip: (page - 1) * pageSize,
      limit: pageSize,
      user_id: userId,
    })
      .then((result) => {
        if (!active) return
        setItems(result.items)
        setTotal(result.total)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        const msg = err instanceof Error ? err.message : '加载打卡记录失败'
        setError(msg)
        setLoading(false)
        message.error(msg)
      })
    return () => {
      active = false
    }
  }, [page, pageSize, userId, reloadKey])

  return (
    <>
      <h1 className="page-title">打卡记录</h1>
      <div className="table-toolbar">
        <InputNumber
          min={1}
          precision={0}
          placeholder="按 user_id 筛选"
          value={userIdInput}
          onChange={(value) => setUserIdInput(value)}
          style={{ width: 200 }}
        />
        <Button
          type="primary"
          onClick={() => {
            setUserId(userIdInput ?? undefined)
            setPage(1)
          }}
        >
          查询
        </Button>
        <Button
          onClick={() => {
            setUserIdInput(null)
            setUserId(undefined)
            setPage(1)
          }}
        >
          重置
        </Button>
        <Button onClick={() => setReloadKey((key) => key + 1)}>刷新</Button>
      </div>
      {error && (
        <Alert
          type="error"
          showIcon
          message="打卡记录加载失败"
          description={error}
          style={{ marginBottom: 16 }}
          action={
            <Button size="small" onClick={() => setReloadKey((key) => key + 1)}>
              重试
            </Button>
          }
        />
      )}
      <Table<AdminCheckInOut>
        rowKey="id"
        columns={columns}
        dataSource={items}
        loading={loading}
        pagination={false}
        scroll={{ x: 1000 }}
      />
      <div className="pagination-wrap">
        <Pagination
          current={page}
          pageSize={pageSize}
          total={total}
          showSizeChanger
          showTotal={(count) => `共 ${count} 条`}
          onChange={(nextPage, nextSize) => {
            setPage(nextPage)
            setPageSize(nextSize)
          }}
        />
      </div>
    </>
  )
}
