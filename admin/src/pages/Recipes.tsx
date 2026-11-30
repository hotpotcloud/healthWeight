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
import { createRecipe, deleteRecipe, listRecipes, updateRecipe } from '../api'
import { RECIPE_CATEGORY_LABEL, RECIPE_CATEGORY_OPTIONS } from '../types'
import type { RecipeCategory, RecipeOut } from '../types'

interface RecipeFormValues {
  title: string
  category: RecipeCategory
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
  ingredients: string
  steps: string
  tips: string
  emoji: string
  tags: string
  is_published: boolean
  sort_order: number
}

const DEFAULT_RECIPE: RecipeFormValues = {
  title: '',
  category: 'breakfast',
  calories: 0,
  protein_g: 0,
  carbs_g: 0,
  fat_g: 0,
  ingredients: '',
  steps: '',
  tips: '',
  emoji: '🍽️',
  tags: '',
  is_published: true,
  sort_order: 0,
}

const toFormValues = (record: RecipeOut): RecipeFormValues => ({
  title: record.title,
  category: record.category,
  calories: record.calories,
  protein_g: record.protein_g,
  carbs_g: record.carbs_g,
  fat_g: record.fat_g,
  ingredients: record.ingredients,
  steps: record.steps,
  tips: record.tips,
  emoji: record.emoji,
  tags: record.tags,
  is_published: record.is_published,
  sort_order: record.sort_order,
})

const RECIPE_CATEGORY_COLOR: Record<RecipeCategory, string> = {
  breakfast: 'orange',
  lunch: 'blue',
  dinner: 'purple',
  snack: 'cyan',
}

const DEFAULT_PAGE_SIZE = 10

export default function Recipes() {
  const [form] = Form.useForm<RecipeFormValues>()
  const [items, setItems] = useState<RecipeOut[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<RecipeOut | null>(null)
  // 每次打开弹窗更换 Form 的 key，强制按新的 initialValues 重新初始化
  const [formSeed, setFormSeed] = useState(0)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    listRecipes({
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
        const msg = err instanceof Error ? err.message : '加载食谱列表失败'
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

  const openEdit = (record: RecipeOut) => {
    setEditing(record)
    setFormSeed((seed) => seed + 1)
    setModalOpen(true)
  }

  const handleSubmit = async (values: RecipeFormValues) => {
    setSubmitting(true)
    try {
      if (editing) {
        await updateRecipe(editing.id, values)
      } else {
        await createRecipe(values)
      }
      message.success(editing ? '食谱更新成功' : '食谱创建成功')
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
      await deleteRecipe(id)
      message.success('删除成功')
      setReloadKey((key) => key + 1)
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : '删除失败，请重试')
    }
  }

  const columns: TableProps<RecipeOut>['columns'] = [
    {
      title: '图标',
      dataIndex: 'emoji',
      key: 'emoji',
      width: 70,
      render: (value: string) => <span style={{ fontSize: 20 }}>{value || '🍽️'}</span>,
    },
    { title: '标题', dataIndex: 'title', key: 'title' },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      render: (value: RecipeCategory) => (
        <Tag color={RECIPE_CATEGORY_COLOR[value]}>{RECIPE_CATEGORY_LABEL[value] ?? value}</Tag>
      ),
    },
    { title: '热量(kcal)', dataIndex: 'calories', key: 'calories', width: 110 },
    {
      title: '蛋白/碳水/脂肪(g)',
      key: 'nutrition',
      render: (_: unknown, record: RecipeOut) =>
        `${record.protein_g} / ${record.carbs_g} / ${record.fat_g}`,
    },
    { title: '排序', dataIndex: 'sort_order', key: 'sort_order', width: 80 },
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
      render: (_: unknown, record: RecipeOut) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title="删除食谱"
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
      <h1 className="page-title">食谱管理</h1>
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
          新增食谱
        </Button>
        <Button onClick={() => setReloadKey((key) => key + 1)}>刷新</Button>
      </div>
      {error && (
        <Alert
          type="error"
          showIcon
          message="食谱列表加载失败"
          description={error}
          style={{ marginBottom: 16 }}
          action={
            <Button size="small" onClick={() => setReloadKey((key) => key + 1)}>
              重试
            </Button>
          }
        />
      )}
      <Table<RecipeOut>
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
        title={editing ? '编辑食谱' : '新增食谱'}
        okText="保存"
        cancelText="取消"
        confirmLoading={submitting}
        onOk={() => form.submit()}
        onCancel={() => setModalOpen(false)}
        width={680}
        style={{ top: 24 }}
      >
        <Form<RecipeFormValues>
          key={formSeed}
          form={form}
          layout="vertical"
          initialValues={editing ? toFormValues(editing) : DEFAULT_RECIPE}
          onFinish={handleSubmit}
          style={{ marginTop: 16, maxHeight: '62vh', overflowY: 'auto', paddingRight: 8 }}
        >
          <Form.Item
            name="title"
            label="标题"
            rules={[
              { required: true, message: '请输入食谱标题' },
              { max: 128, message: '标题不超过 128 个字符' },
            ]}
          >
            <Input maxLength={128} placeholder="如：鸡胸肉藜麦沙拉" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="category"
                label="分类"
                rules={[{ required: true, message: '请选择分类' }]}
              >
                <Select options={RECIPE_CATEGORY_OPTIONS} placeholder="请选择分类" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="calories"
                label="热量(kcal)"
                rules={[
                  { type: 'number', min: 0, max: 10000, message: '请输入 0 - 10000 之间的数值' },
                ]}
              >
                <InputNumber min={0} max={10000} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="protein_g"
                label="蛋白质(g)"
                rules={[{ type: 'number', min: 0, message: '蛋白质不能为负数' }]}
              >
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="carbs_g"
                label="碳水(g)"
                rules={[{ type: 'number', min: 0, message: '碳水不能为负数' }]}
              >
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="fat_g"
                label="脂肪(g)"
                rules={[{ type: 'number', min: 0, message: '脂肪不能为负数' }]}
              >
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="ingredients" label="食材（每行一项）">
            <Input.TextArea rows={3} placeholder={'鸡胸肉 120g\n藜麦 50g\n生菜 适量'} />
          </Form.Item>
          <Form.Item name="steps" label="做法步骤">
            <Input.TextArea rows={3} placeholder={'1. 鸡胸肉煎熟\n2. 拌入藜麦与生菜'} />
          </Form.Item>
          <Form.Item name="tips" label="小贴士">
            <Input.TextArea rows={2} placeholder="少油少盐，可用橄榄油替代沙拉酱" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="emoji" label="图标 Emoji">
                <Input maxLength={16} placeholder="🥗" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="sort_order"
                label="排序值"
                rules={[{ type: 'number', min: 0, message: '排序值不能为负数' }]}
              >
                <InputNumber min={0} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="is_published" label="发布状态" valuePropName="checked">
                <Switch checkedChildren="已发布" unCheckedChildren="未发布" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="tags" label="标签（逗号分隔）">
            <Input maxLength={255} placeholder="高蛋白,低脂" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
