import { useEffect, useState } from 'react'
import { Alert, Button, Input, Pagination, Table, Tag, message } from 'antd'
import type { TableProps } from 'antd'
import dayjs from 'dayjs'
import { listUsers } from '../api'
import { GENDER_LABEL, ROLE_LABEL } from '../types'
import type { Gender, Role, UserOut } from '../types'

const DEFAULT_PAGE_SIZE = 10

const columns: TableProps<UserOut>['columns'] = [
  { title: 'ID', dataIndex: 'id', key: 'id', width: 80 },
  {
    title: '昵称',
    dataIndex: 'nickname',
    key: 'nickname',
    render: (value: string) => value || '—',
  },
  {
    title: 'openid',
    dataIndex: 'openid',
    key: 'openid',
    render: (value: string | null) => value || '—',
  },
  {
    title: '性别',
    dataIndex: 'gender',
    key: 'gender',
    render: (value: Gender) => GENDER_LABEL[value] ?? value,
  },
  {
    title: '身高(cm)',
    dataIndex: 'height_cm',
    key: 'height_cm',
    render: (value: number | null) => (value === null ? '—' : value),
  },
  {
    title: '目标体重(kg)',
    dataIndex: 'target_weight_kg',
    key: 'target_weight_kg',
    render: (value: number | null) => (value === null ? '—' : value),
  },
  {
    title: '角色',
    dataIndex: 'role',
    key: 'role',
    render: (value: Role) => (
      <Tag color={value === 'admin' ? 'gold' : 'default'}>{ROLE_LABEL[value] ?? value}</Tag>
    ),
  },
  {
    title: '注册时间',
    dataIndex: 'created_at',
    key: 'created_at',
    render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
  },
]

export default function Users() {
  const [items, setItems] = useState<UserOut[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    listUsers({
      skip: (page - 1) * pageSize,
      limit: pageSize,
      keyword: keyword || undefined,
    })
      .then((result) => {
        if (!active) return
        setItems(result.items)
        setTotal(result.total)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        const msg = err instanceof Error ? err.message : '加载用户列表失败'
        setError(msg)
        setLoading(false)
        message.error(msg)
      })
    return () => {
      active = false
    }
  }, [page, pageSize, keyword, reloadKey])

  return (
    <>
      <h1 className="page-title">用户管理</h1>
      <div className="table-toolbar">
        <Input.Search
          placeholder="按昵称或 openid 搜索"
          allowClear
          onSearch={(value) => {
            setKeyword(value.trim())
            setPage(1)
          }}
          style={{ maxWidth: 320 }}
        />
        <Button onClick={() => setReloadKey((key) => key + 1)}>刷新</Button>
      </div>
      {error && (
        <Alert
          type="error"
          showIcon
          message="用户列表加载失败"
          description={error}
          style={{ marginBottom: 16 }}
          action={
            <Button size="small" onClick={() => setReloadKey((key) => key + 1)}>
              重试
            </Button>
          }
        />
      )}
      <Table<UserOut>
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
