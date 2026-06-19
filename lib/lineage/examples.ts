export type SQLExample = {
  id: string
  name: string
  description: string
  sql: string
  category: 'analytics' | 'etl' | 'reporting' | 'transformation'
}

export const sqlExamples: SQLExample[] = [
  {
    id: 'ecommerce-analytics',
    name: 'E-commerce Analytics',
    description: 'Analisa vendas por cliente com JOIN entre orders, customers e products',
    category: 'analytics',
    sql: `SELECT 
    c.customer_id,
    c.customer_name,
    c.email,
    COUNT(DISTINCT o.order_id) AS total_orders,
    SUM(oi.quantity * p.price) AS total_spent,
    AVG(oi.quantity * p.price) AS avg_order_value,
    MAX(o.order_date) AS last_purchase_date
FROM customers c
INNER JOIN orders o ON c.customer_id = o.customer_id
INNER JOIN order_items oi ON o.order_id = oi.order_id
INNER JOIN products p ON oi.product_id = p.product_id
WHERE o.order_date >= DATE_SUB(CURRENT_DATE, INTERVAL 1 YEAR)
GROUP BY c.customer_id, c.customer_name, c.email
HAVING total_spent > 1000
ORDER BY total_spent DESC`,
  },
  {
    id: 'data-warehouse-etl',
    name: 'Data Warehouse ETL',
    description: 'Pipeline ETL com CTEs para transformar dados de vendas em dimensões',
    category: 'etl',
    sql: `WITH daily_sales AS (
    SELECT 
        DATE(order_date) AS sale_date,
        product_id,
        SUM(quantity) AS units_sold,
        SUM(quantity * unit_price) AS revenue
    FROM raw_orders
    WHERE order_status = 'completed'
    GROUP BY DATE(order_date), product_id
),
product_metrics AS (
    SELECT 
        p.product_id,
        p.product_name,
        p.category_id,
        ds.sale_date,
        ds.units_sold,
        ds.revenue,
        LAG(ds.revenue) OVER (PARTITION BY p.product_id ORDER BY ds.sale_date) AS prev_day_revenue
    FROM products p
    INNER JOIN daily_sales ds ON p.product_id = ds.product_id
),
category_summary AS (
    SELECT 
        c.category_name,
        pm.sale_date,
        SUM(pm.units_sold) AS category_units,
        SUM(pm.revenue) AS category_revenue,
        AVG(pm.revenue - COALESCE(pm.prev_day_revenue, 0)) AS avg_daily_change
    FROM product_metrics pm
    INNER JOIN categories c ON pm.category_id = c.category_id
    GROUP BY c.category_name, pm.sale_date
)
INSERT INTO fact_daily_sales (category_name, sale_date, units_sold, revenue, daily_change)
SELECT 
    category_name,
    sale_date,
    category_units,
    category_revenue,
    avg_daily_change
FROM category_summary`,
  },
  {
    id: 'user-funnel',
    name: 'User Conversion Funnel',
    description: 'Analisa funil de conversao com subqueries aninhadas',
    category: 'analytics',
    sql: `SELECT 
    funnel_stage,
    user_count,
    ROUND(user_count * 100.0 / first_stage_count, 2) AS conversion_rate
FROM (
    SELECT 
        'Visitors' AS funnel_stage,
        1 AS stage_order,
        COUNT(DISTINCT user_id) AS user_count,
        COUNT(DISTINCT user_id) AS first_stage_count
    FROM page_views
    WHERE event_date >= CURRENT_DATE - INTERVAL '30 days'
    
    UNION ALL
    
    SELECT 
        'Signups' AS funnel_stage,
        2 AS stage_order,
        COUNT(DISTINCT user_id) AS user_count,
        (SELECT COUNT(DISTINCT user_id) FROM page_views WHERE event_date >= CURRENT_DATE - INTERVAL '30 days') AS first_stage_count
    FROM user_signups
    WHERE signup_date >= CURRENT_DATE - INTERVAL '30 days'
    
    UNION ALL
    
    SELECT 
        'First Purchase' AS funnel_stage,
        3 AS stage_order,
        COUNT(DISTINCT customer_id) AS user_count,
        (SELECT COUNT(DISTINCT user_id) FROM page_views WHERE event_date >= CURRENT_DATE - INTERVAL '30 days') AS first_stage_count
    FROM orders
    WHERE order_date >= CURRENT_DATE - INTERVAL '30 days'
      AND is_first_order = true
    
    UNION ALL
    
    SELECT 
        'Repeat Purchase' AS funnel_stage,
        4 AS stage_order,
        COUNT(DISTINCT customer_id) AS user_count,
        (SELECT COUNT(DISTINCT user_id) FROM page_views WHERE event_date >= CURRENT_DATE - INTERVAL '30 days') AS first_stage_count
    FROM orders
    WHERE order_date >= CURRENT_DATE - INTERVAL '30 days'
      AND is_first_order = false
) funnel_data
ORDER BY stage_order`,
  },
  {
    id: 'financial-report',
    name: 'Financial Report',
    description: 'Relatorio financeiro com window functions e agregacoes complexas',
    category: 'reporting',
    sql: `WITH monthly_revenue AS (
    SELECT 
        DATE_TRUNC('month', transaction_date) AS month,
        account_id,
        transaction_type,
        SUM(amount) AS total_amount
    FROM financial_transactions
    WHERE transaction_date >= DATE_TRUNC('year', CURRENT_DATE)
    GROUP BY DATE_TRUNC('month', transaction_date), account_id, transaction_type
),
account_balances AS (
    SELECT 
        a.account_id,
        a.account_name,
        a.account_type,
        mr.month,
        SUM(CASE WHEN mr.transaction_type = 'credit' THEN mr.total_amount ELSE 0 END) AS credits,
        SUM(CASE WHEN mr.transaction_type = 'debit' THEN mr.total_amount ELSE 0 END) AS debits,
        SUM(CASE WHEN mr.transaction_type = 'credit' THEN mr.total_amount ELSE -mr.total_amount END) AS net_change
    FROM accounts a
    LEFT JOIN monthly_revenue mr ON a.account_id = mr.account_id
    GROUP BY a.account_id, a.account_name, a.account_type, mr.month
)
SELECT 
    account_name,
    account_type,
    month,
    credits,
    debits,
    net_change,
    SUM(net_change) OVER (PARTITION BY account_id ORDER BY month) AS running_balance,
    RANK() OVER (PARTITION BY month ORDER BY net_change DESC) AS monthly_rank
FROM account_balances
WHERE month IS NOT NULL
ORDER BY account_type, account_name, month`,
  },
]

export function getExampleById(id: string): SQLExample | undefined {
  return sqlExamples.find((example) => example.id === id)
}

export function getExamplesByCategory(category: SQLExample['category']): SQLExample[] {
  return sqlExamples.filter((example) => example.category === category)
}
