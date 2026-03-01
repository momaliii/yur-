// Custom Metrics Engine (v2)
// Safe formula evaluator for computed KPIs
// Supports: built-in metrics (spend, clicks, impressions, conversions, revenue)
//           custom metrics from extraMetrics (extra.leads, extra.custom_field, etc.)

// Safe expression evaluator (no eval)
// Supports: +, -, *, /, parentheses, and numeric literals
// Variables: spend, clicks, impressions, conversions, revenue, extra.*
export function evaluateFormula(formula, context) {
  if (!formula || typeof formula !== 'string') {
    throw new Error('Invalid formula');
  }

  // Extract variables from formula
  const variables = extractVariables(formula);
  
  // Replace variables with values
  let expression = formula;
  for (const varName of variables) {
    const value = getVariableValue(varName, context);
    if (value === null || value === undefined) {
      throw new Error(`Variable ${varName} not found in context`);
    }
    // Replace variable with its numeric value
    expression = expression.replace(new RegExp(`\\b${escapeRegex(varName)}\\b`, 'g'), String(value));
  }

  // Validate expression contains only safe characters
  if (!/^[0-9+\-*/().\s]+$/.test(expression)) {
    throw new Error('Formula contains invalid characters');
  }

  // Evaluate using Function constructor (safer than eval, but still requires validation)
  try {
    // eslint-disable-next-line no-new-func
    const result = new Function(`return ${expression}`)();
    if (typeof result !== 'number' || !isFinite(result)) {
      throw new Error('Formula result is not a valid number');
    }
    return result;
  } catch (error) {
    throw new Error(`Formula evaluation failed: ${error.message}`);
  }
}

function extractVariables(formula) {
  // Match variable names: spend, clicks, impressions, conversions, revenue, extra.anything
  const variablePattern = /\b(spend|clicks|impressions|conversions|revenue|extra\.\w+)\b/g;
  const matches = formula.match(variablePattern) || [];
  return [...new Set(matches)]; // Remove duplicates
}

function getVariableValue(varName, context) {
  if (varName.startsWith('extra.')) {
    const key = varName.replace('extra.', '');
    return context.extra?.[key] ?? null;
  }
  return context[varName] ?? null;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Compute all custom metrics for a metric row
export function computeCustomMetrics(metricRow, metricDefinitions) {
  const results = {};
  
  for (const def of metricDefinitions || []) {
    if (def.metricType === 'computed' && def.formula) {
      try {
        const context = {
          spend: metricRow.spend || 0,
          clicks: metricRow.clicks || 0,
          impressions: metricRow.impressions || 0,
          conversions: metricRow.conversions || 0,
          revenue: metricRow.revenue || 0,
          extra: metricRow.extraMetrics || {},
        };
        results[def.metricKey] = evaluateFormula(def.formula, context);
      } catch (error) {
        console.warn(`Failed to compute metric ${def.metricKey}:`, error);
        results[def.metricKey] = null;
      }
    }
  }
  
  return results;
}

// Format computed metric value based on format rules
export function formatComputedMetric(value, definition) {
  if (value === null || value === undefined) return 'N/A';
  
  const rules = definition.formatRules || {};
  const decimals = rules.decimals ?? 2;
  const prefix = rules.prefix || '';
  const suffix = rules.suffix || '';
  
  let formatted = value.toFixed(decimals);
  
  if (definition.unit === 'percent') {
    formatted = (value * 100).toFixed(decimals) + '%';
  } else if (definition.unit === 'currency') {
    formatted = prefix + formatted + suffix;
  } else {
    formatted = prefix + formatted + suffix;
  }
  
  return formatted;
}

// Aggregate metrics with custom computations
export function aggregateMetrics(metrics, metricDefinitions = []) {
  const totals = {
    spend: 0,
    impressions: 0,
    clicks: 0,
    conversions: 0,
    revenue: 0,
  };
  
  // Sum built-in metrics
  for (const metric of metrics || []) {
    totals.spend += metric.spend || 0;
    totals.impressions += metric.impressions || 0;
    totals.clicks += metric.clicks || 0;
    totals.conversions += metric.conversions || 0;
    totals.revenue += metric.revenue || 0;
  }
  
  // Compute custom metrics from totals
  const customTotals = {};
  for (const def of metricDefinitions) {
    if (def.metricType === 'computed' && def.formula) {
      try {
        const context = {
          spend: totals.spend,
          clicks: totals.clicks,
          impressions: totals.impressions,
          conversions: totals.conversions,
          revenue: totals.revenue,
          extra: {}, // Aggregate extra metrics if needed
        };
        customTotals[def.metricKey] = evaluateFormula(def.formula, context);
      } catch (error) {
        console.warn(`Failed to compute aggregate for ${def.metricKey}:`, error);
      }
    }
  }
  
  return { ...totals, ...customTotals };
}
