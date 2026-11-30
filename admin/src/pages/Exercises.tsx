import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  message,
} from 'antd'
import type { TableProps } from 'antd'
import dayjs from 'dayjs'
import { createExercise, deleteExercise, listExercises, updateExercise } from '../api'
import {
  EXERCISE_CATEGORY_LABEL,
  EXERCISE_CATEGORY_OPTIONS,
  INTENSITY_LABEL,
  INTENSITY_OPTIONS,
} from '../types'
import type { ExerciseCategory, ExerciseOut, Intensity } from '../types'

interface ExerciseFormValues {
  title: string
  category: ExerciseCategory
  intensity: Intensity
  duration_min: number
  calories_burned: number
  description: string
  key_points: string
  emoji: string
  is_published: boolean
}

const DEFAULT_EXERCISE: ExerciseFormValues = {
  title: '',
  category: 'cardio',
  intensity: 'low',
  duration_min: 30,
  calories_burned: 0,
  description: '',
  key_points: '',
  emoji: '🏃',
  is_published: true,
}

const toFormValues = (record: ExerciseOut): ExerciseFormValues => ({
  title: record.title,
  category: record.category,
  intensity: record.intensity,
  duration_min: record.duration_min,
  calories_burned: record.calories_burned,
  description: record.description,
  key_points: record.key_points,
  emoji: record.emoji,
  is_published: record.is_published,
})

const EXERCISE_CATEGORY_COLOR: Record<ExerciseCategory, string> = {
  cardio: 'blue',
  strength: 'orange',
  stretch: 'green',
}

const INTENSITY_COLOR: Record<Intensity, string> = {
  low: 'green',
  medium: 'orange',
  high: 'red',
}

const DEFAULT_PAGE_SIZE = 10

export default function Exercises() {
  const [form] = Form.useForm<ExerciseFormValues>()
  const [items, setItems] = useState<ExerciseOut[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ExerciseOut | null>(null)
  const [formSeed, setFormSeed] = useState(0)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    listExercises({
      published_only: false,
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
        const msg = err instanceof Error ? err.message : '加载运动建议列表失败'
        setError(msg)
        setLoading(false)
        message.error(msg)
      })
    return () => {
      active = false
    }
  }, [page, pageSize, keyword, reloadKey])

  const openCreate = () => {
    setEditing(null)
    setFormSeed((seed) => seed + 1)
    setModalOpen(true)
  }

  const openEdit = (record: ExerciseOut) => {
    setEditing(record)
    setFormSeed((seed) => seed + 1)
    setModalOpen(true)
  }

  const handleSubmit = async (values: ExerciseFormValues) => {
    setSubmitting(true)
    try {
      if (editing) {
        await updateExercise(editing.id, values)
      } else {
        await createExercise(values)
      }
      message.success(editing ? '运动建议更新成功' : '运动建议创建成功')
      setModalOpen(false)
      setReloadKey((key) => key + 1)
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : '保存失败，请重试')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await deleteExercise(id)
      message.success('删除成功')
      setReloadKey((key) => key + 1)
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : '删除失败，请重试')
    }
  }

  const columns: TableProps<ExerciseOut>['columns'] = [
    {
      title: '图标',
      dataIndex: 'emoji',
      key: 'emoji',
      width: 70,
      render: (value: string) => <span style={{ fontSize: 20 }}>{value || '🏃'}</span>,
    },
    { title: '标题', dataIndex: 'title', key: 'title' },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      render: (value: ExerciseCategory) => (
        <Tag color={EXERCISE_CATEGORY_COLOR[value]}>
          {EXERCISE_CATEGORY_LABEL[value] ?? value}
        </Tag>
      ),
    },
    {
      title: '强度',
      dataIndex: 'intensity',
      key: 'intensity',
      render: (value: Intensity) => (
        <Tag color={INTENSITY_COLOR[value]}>{INTENSITY_LABEL[value] ?? value}</Tag>
      ),
    },
    { title: '时长(min)', dataIndex: 'duration_min', key: 'duration_min', width: 110 },
    {
      title: '消耗热量(kcal)',
      dataIndex: 'calories_burned',
      key: 'calories_burned',
      width: 140,
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      render: (value: string) => value || '—',
    },
    {
      title: '发布状态',
      dataIndex: 'is_published',
      key: 'is_published',
      render: (value: boolean) => (
        <Tag color={value ? 'success' : 'default'}>{value ? '已发布' : '未发布'}</Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      fixed: 'right',
      render: (_: unknown, record: ExerciseOut) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title="删除运动建议"
            description={`确定删除「${record.title}」吗？`}
            onConfirm={() => handleDelete(record.id)}
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <>
      <h1 className="page-title">运动管理</h1>
      <div className="table-toolbar">
        <Input.Search
          placeholder="按标题搜索"
          allowClear
          onSearch={(value) => {
            setKeyword(value.trim())
            setPage(1)
          }}
          style={{ maxWidth: 280 }}
        />
        <Button type="primary" onClick={openCreate}>
          新增运动建议
        </Button>
        <Button onClick={() => setReloadKey((key) => key + 1)}>刷新</Button>
      </div>
      {error && (
        <Alert
          type="error"
          showIcon
          message="运动建议列表加载失败"
          description={error}
          style={{ marginBottom: 16 }}
          action={
            <Button size="small" onClick={() => setReloadKey((key) => key + 1)}>
              重试
            </Button>
          }
        />
      )}
      <Table<ExerciseOut>
        rowKey="id"
        columns={columns}
        dataSource={items}
        loading={loading}
        pagination={false}
        scroll={{ x: 1300 }}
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

      <Modal
        open={modalOpen}
        title={editing ? '编辑运动建议' : '新增运动建议'}
        okText="保存"
        cancelText="取消"
        confirmLoading={submitting}
        onOk={() => form.submit()}
        onCancel={() => setModalOpen(false)}
        width={640}
        style={{ top: 24 }}
      >
        <Form<ExerciseFormValues>
          key={formSeed}
          form={form}
          layout="vertical"
          initialValues={editing ? toFormValues(editing) : DEFAULT_EXERCISE}
          onFinish={handleSubmit}
          style={{ marginTop: 16 }}
        >
          <Form.Item
            name="title"
            label="标题"
            rules={[
              { required: true, message: '请输入运动建议标题' },
              { max: 128, message: '标题不超过 128 个字符' },
            ]}
          >
            <Input maxLength={128} placeholder="如：快走" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="category"
                label="分类"
                rules={[{ required: true, message: '请选择分类' }]}
              >
                <Select options={EXERCISE_CATEGORY_OPTIONS} placeholder="请选择分类" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="intensity"
                label="强度"
                rules={[{ required: true, message: '请选择强度' }]}
              >
                <Select options={INTENSITY_OPTIONS} placeholder="请选择强度" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="emoji" label="图标 Emoji">
                <Input maxLength={16} placeholder="🚶" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="duration_min"
                label="时长(min)"
                rules={[
                  { type: 'number', min: 0, max: 1440, message: '请输入 0 - 1440 之间的数值' },
                ]}
              >
                <InputNumber min={0} max={1440} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="calories_burned"
                label="消耗热量(kcal)"
                rules={[
                  { type: 'number', min: 0, max: 10000, message: '请输入 0 - 10000 之间的数值' },
                ]}
              >
                <InputNumber min={0} max={10000} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} placeholder="低冲击有氧，适合减重初期" />
          </Form.Item>
          <Form.Item name="key_points" label="动作要点（每行一项）">
            <Input.TextArea rows={3} placeholder={'保持每分钟 100-120 步\n微微出汗即可'} />
          </Form.Item>
          <Form.Item name="is_published" label="发布状态" valuePropName="checked">
            <Switch checkedChildren="已发布" unCheckedChildren="未发布" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
