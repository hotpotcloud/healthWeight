import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  Row,
  Spin,
  Statistic,
  Table,
  Tag,
  message,
} from 'antd'
import type { TableProps } from 'antd'
import dayjs from 'dayjs'
import { statsOverview } from '../api'
import { MOOD_LABEL } from '../types'
import type { AdminCheckInOut, Mood, StatsOverviewOut } from '../types'

const MOOD_COLOR: Record<Mood, string> = {
  great: 'green',
  good: 'blue',
  normal: 'default',
  bad: 'red',
}

const columns: TableProps<AdminCheckInOut>['columns'] = [
  {
    title: '打卡日期',
    dataIndex: 'checkin_date',
    key: 'checkin_date',
    render: (value: string) => dayjs(value).format('YYYY-MM-DD'),
  },
  { title: '用户昵称', dataIndex: 'nickname', key: 'nickname' },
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

export default function Dashboard() {
  const [data, setData] = useState<StatsOverviewOut | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    statsOverview()
      .then((result) => {
        if (!active) return
        setData(result)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        const msg = err instanceof Error ? err.message : '加载统计数据失败'
        setError(msg)
        setLoading(false)
        message.error(msg)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const statItems: { title: string; value: number | string }[] = data
    ? [
        { title: '用户总数', value: data.user_count },
        { title: '打卡总数', value: data.checkin_count },
        { title: '今日打卡', value: data.today_checkin_count },
        { title: '体重记录', value: data.weight_record_count },
        { title: '食谱数量', value: data.recipe_count },
        { title: '运动建议', value: data.exercise_count },
        { title: '平均体重(kg)', value: data.avg_weight_kg ?? '—' },
      ]
    : []

  return (
    <>
      <h1 className="page-title">数据概览</h1>
      {error && (
        <Alert
          type="error"
          showIcon
          message="数据加载失败"
          description={error}
          style={{ marginBottom: 16 }}
          action={
            <Button size="small" onClick={() => setReloadKey((key) => key + 1)}>
              重试
            </Button>
          }
        />
      )}
      <Spin spinning={loading}>
        <Row gutter={[16, 16]}>
          {statItems.map((item) => (
            <Col key={item.title} xs={24} sm={12} md={8} lg={6}>
              <Card size="small">
                <Statistic title={item.title} value={item.value} />
              </Card>
            </Col>
          ))}
        </Row>
        <Card title="最近打卡" size="small" style={{ marginTop: 16 }}>
          <Table<AdminCheckInOut>
            rowKey="id"
            columns={columns}
            dataSource={data?.recent_checkins ?? []}
            loading={loading}
            pagination={false}
            scroll={{ x: 800 }}
          />
        </Card>
      </Spin>
    </>
  )
}
