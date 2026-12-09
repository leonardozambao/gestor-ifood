const INVENTORY_SHEET = 'Estoque';
const PRODUCTS_SHEET = 'Produtos';
const SPREADSHEET_PROPERTY = 'INVENTORY_SPREADSHEET_ID';

const INVENTORY_HEADERS = [
  'ID',
  'Ingrediente',
  'Unidade',
  'Quantidade comprada',
  'Quantidade em estoque',
  'Custo total de compras',
  'Custo medio por unidade',
  'Quantidade consumida',
  'Atualizado em'
];

const PRODUCT_HEADERS = [
  'ID',
  'Produto',
  'Receita (JSON)',
  'Custo da embalagem',
  'Outros custos',
  'Taxa iFood (%)',
  'Margem desejada (%)',
  'Preco de venda',
  'Atualizado em',
  'Rendimento (unidades)'
];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Estoque e precificacao - Loja de doces')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getAppData() {
  const spreadsheet = getSpreadsheet_();
  return {
    spreadsheetUrl: spreadsheet.getUrl(),
    inventory: readInventory_(spreadsheet.getSheetByName(INVENTORY_SHEET)),
    products: readProducts_(spreadsheet.getSheetByName(PRODUCTS_SHEET))
  };
}

function addPurchase(purchase) {
  const name = requiredText_(purchase.name, 'Informe o nome do ingrediente.');
  const unit = requiredText_(purchase.unit, 'Selecione a unidade.');
  const quantity = positiveNumber_(purchase.quantity, 'A quantidade comprada deve ser maior que zero.');
  const cost = positiveNumber_(purchase.cost, 'O custo da compra deve ser maior que zero.');
  const spreadsheet = getSpreadsheet_();

  withWriteLock_(function () {
    const sheet = spreadsheet.getSheetByName(INVENTORY_SHEET);
    const rows = sheet.getDataRange().getValues();
    const normalizedName = name.toLocaleLowerCase('pt-BR');
    let rowIndex = rows.findIndex(function (row, index) {
      return index > 0 && String(row[1]).trim().toLocaleLowerCase('pt-BR') === normalizedName;
    });

    if (rowIndex < 0) {
      sheet.appendRow([
        Utilities.getUuid(), name, unit, quantity, quantity, cost, cost / quantity, 0, new Date()
      ]);
      return;
    }

    const row = rows[rowIndex];
    if (String(row[2]) !== unit) {
      throw new Error('Esse ingrediente ja existe com a unidade "' + row[2] + '". Use a mesma unidade para novas compras.');
    }

    const totalPurchased = numberFromCell_(row[3]) + quantity;
    const stockOnHand = numberFromCell_(row[4]) + quantity;
    const totalCost = numberFromCell_(row[5]) + cost;
    sheet.getRange(rowIndex + 1, 2, 1, 8).setValues([[
      String(row[1]), unit, totalPurchased, stockOnHand, totalCost,
      totalCost / totalPurchased, numberFromCell_(row[7]), new Date()
    ]]);
  });

  return getAppData();
}

function consumeStock(id, quantity) {
  const amount = positiveNumber_(quantity, 'A quantidade usada deve ser maior que zero.');
  const spreadsheet = getSpreadsheet_();
  withWriteLock_(function () {
    const sheet = spreadsheet.getSheetByName(INVENTORY_SHEET);
    const rowIndex = findRowById_(sheet, id);
    const row = sheet.getRange(rowIndex, 1, 1, INVENTORY_HEADERS.length).getValues()[0];
    const current = numberFromCell_(row[4]);
    if (amount > current + 1e-9) {
      throw new Error('O uso informado e maior que o estoque atual (' + current + ' ' + row[2] + ').');
    }
    sheet.getRange(rowIndex, 5).setValue(Math.max(0, current - amount));
    sheet.getRange(rowIndex, 8).setValue(numberFromCell_(row[7]) + amount);
    sheet.getRange(rowIndex, 9).setValue(new Date());
  });
  return getAppData();
}

function adjustStock(id, quantity) {
  const amount = nonNegativeNumber_(quantity, 'O estoque atual nao pode ser negativo.');
  const spreadsheet = getSpreadsheet_();
  withWriteLock_(function () {
    const sheet = spreadsheet.getSheetByName(INVENTORY_SHEET);
    const rowIndex = findRowById_(sheet, id);
    sheet.getRange(rowIndex, 5).setValue(amount);
    sheet.getRange(rowIndex, 9).setValue(new Date());
  });
  return getAppData();
}

function saveProduct(product) {
  const name = requiredText_(product.name, 'Informe o nome do produto.');
  const recipe = Array.isArray(product.recipe) ? product.recipe : [];
  if (recipe.length === 0) {
    throw new Error('Adicione ao menos um ingrediente a receita.');
  }
  const packagingCost = nonNegativeNumber_(product.packagingCost, 'O custo da embalagem nao pode ser negativo.');
  const otherCosts = nonNegativeNumber_(product.otherCosts, 'Os outros custos nao podem ser negativos.');
  const yieldQuantity = positiveInteger_(product.yieldQuantity, 'O rendimento deve ser um numero inteiro maior que zero.');
  const feePercent = percentage_(product.feePercent, 'A taxa do iFood deve estar entre 0 e 100%.');
  const marginPercent = percentage_(product.marginPercent, 'A margem desejada deve estar entre 0 e 100%.');
  if (feePercent + marginPercent >= 100) {
    throw new Error('A taxa do iFood somada a margem desejada deve ser menor que 100%.');
  }
  const salePrice = positiveNumber_(product.salePrice, 'O preco de venda deve ser maior que zero.');
  const spreadsheet = getSpreadsheet_();

  withWriteLock_(function () {
    const inventory = readInventory_(spreadsheet.getSheetByName(INVENTORY_SHEET));
    const inventoryIds = {};
    inventory.forEach(function (item) { inventoryIds[item.id] = true; });
    const cleanRecipe = recipe.map(function (line) {
      const stockId = requiredText_(line.stockId, 'Selecione um ingrediente da receita.');
      if (!inventoryIds[stockId]) {
        throw new Error('Um ingrediente da receita nao existe mais no estoque. Atualize a receita.');
      }
      return {
        stockId: stockId,
        quantity: positiveNumber_(line.quantity, 'A quantidade de cada ingrediente deve ser maior que zero.')
      };
    });

    const sheet = spreadsheet.getSheetByName(PRODUCTS_SHEET);
    const rows = sheet.getDataRange().getValues();
    const id = String(product.id || '').trim();
    const existingIndex = id ? rows.findIndex(function (row, index) {
      return index > 0 && String(row[0]) === id;
    }) : -1;
    const productId = existingIndex >= 0 ? id : Utilities.getUuid();
    const values = [[
      productId,
      name,
      JSON.stringify(cleanRecipe),
      packagingCost,
      otherCosts,
      feePercent,
      marginPercent,
      salePrice,
      new Date(),
      yieldQuantity
    ]];
    if (existingIndex >= 0) {
      sheet.getRange(existingIndex + 1, 1, 1, PRODUCT_HEADERS.length).setValues(values);
    } else {
      sheet.appendRow(values[0]);
    }
  });
  return getAppData();
}

function deleteProduct(id) {
  const spreadsheet = getSpreadsheet_();
  withWriteLock_(function () {
    const sheet = spreadsheet.getSheetByName(PRODUCTS_SHEET);
    sheet.deleteRow(findRowById_(sheet, id));
  });
  return getAppData();
}

function readInventory_(sheet) {
  const rows = sheet.getDataRange().getValues();
  return rows.slice(1).filter(function (row) { return row[0]; }).map(function (row) {
    return {
      id: String(row[0]),
      name: String(row[1]),
      unit: String(row[2]),
      purchasedQuantity: numberFromCell_(row[3]),
      quantityOnHand: numberFromCell_(row[4]),
      totalPurchaseCost: numberFromCell_(row[5]),
      averageUnitCost: numberFromCell_(row[6]),
      consumedQuantity: numberFromCell_(row[7]),
      updatedAt: formatDate_(row[8])
    };
  });
}

function readProducts_(sheet) {
  const rows = sheet.getDataRange().getValues();
  return rows.slice(1).filter(function (row) { return row[0]; }).map(function (row) {
    return {
      id: String(row[0]),
      name: String(row[1]),
      recipe: JSON.parse(String(row[2] || '[]')),
      packagingCost: numberFromCell_(row[3]),
      otherCosts: numberFromCell_(row[4]),
      feePercent: numberFromCell_(row[5]),
      marginPercent: numberFromCell_(row[6]),
      salePrice: numberFromCell_(row[7]),
      updatedAt: formatDate_(row[8]),
      yieldQuantity: numberFromCell_(row[9]) || 1
    };
  });
}

function getSpreadsheet_() {
  const properties = PropertiesService.getScriptProperties();
  let spreadsheetId = properties.getProperty(SPREADSHEET_PROPERTY);
  if (spreadsheetId) {
    const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    ensureSpreadsheetSchema_(spreadsheet);
    return spreadsheet;
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    spreadsheetId = properties.getProperty(SPREADSHEET_PROPERTY);
    if (spreadsheetId) {
      const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
      ensureSpreadsheetSchema_(spreadsheet);
      return spreadsheet;
    }

    const spreadsheet = SpreadsheetApp.create('Estoque e precificacao - Loja de doces');
    properties.setProperty(SPREADSHEET_PROPERTY, spreadsheet.getId());
    const inventory = spreadsheet.getSheets()[0];
    inventory.setName(INVENTORY_SHEET);
    inventory.getRange(1, 1, 1, INVENTORY_HEADERS.length).setValues([INVENTORY_HEADERS]);
    const products = spreadsheet.insertSheet(PRODUCTS_SHEET);
    products.getRange(1, 1, 1, PRODUCT_HEADERS.length).setValues([PRODUCT_HEADERS]);
    [inventory, products].forEach(function (sheet) {
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, sheet.getLastColumn())
        .setBackground('#4f3978')
        .setFontColor('#ffffff')
        .setFontWeight('bold');
      sheet.autoResizeColumns(1, sheet.getLastColumn());
    });
    return spreadsheet;
  } finally {
    lock.releaseLock();
  }
}

function ensureSpreadsheetSchema_(spreadsheet) {
  [
    { sheet: spreadsheet.getSheetByName(INVENTORY_SHEET), headers: INVENTORY_HEADERS },
    { sheet: spreadsheet.getSheetByName(PRODUCTS_SHEET), headers: PRODUCT_HEADERS }
  ].forEach(function (entry) {
    const current = entry.sheet.getRange(1, 1, 1, entry.headers.length).getValues()[0];
    if (entry.headers.some(function (header, index) { return current[index] !== header; })) {
      entry.sheet.getRange(1, 1, 1, entry.headers.length).setValues([entry.headers]);
      entry.sheet.getRange(1, 1, 1, entry.headers.length)
        .setBackground('#4f3978')
        .setFontColor('#ffffff')
        .setFontWeight('bold');
      entry.sheet.autoResizeColumns(1, entry.headers.length);
    }
  });
}

function withWriteLock_(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    callback();
  } finally {
    lock.releaseLock();
  }
}

function findRowById_(sheet, id) {
  const rows = sheet.getDataRange().getValues();
  const rowIndex = rows.findIndex(function (row, index) {
    return index > 0 && String(row[0]) === String(id);
  });
  if (rowIndex < 1) {
    throw new Error('O registro solicitado nao foi encontrado. Atualize a pagina e tente novamente.');
  }
  return rowIndex + 1;
}

function requiredText_(value, message) {
  const text = String(value == null ? '' : value).trim();
  if (!text) {
    throw new Error(message);
  }
  return text;
}

function positiveNumber_(value, message) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new Error(message);
  }
  return number;
}

function positiveInteger_(value, message) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(message);
  }
  return number;
}

function nonNegativeNumber_(value, message) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new Error(message);
  }
  return number;
}

function percentage_(value, message) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 100) {
    throw new Error(message);
  }
  return number;
}

function numberFromCell_(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function formatDate_(value) {
  if (!value) {
    return '';
  }
  return value instanceof Date
    ? Utilities.formatDate(value, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm')
    : String(value);
}
