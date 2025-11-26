
exports.Connectiontype = {
  // 'iTracks': '1',
  // 'WMS': '2',
  // 'iCATS': '3',
  // 'ICE': '4',
  // 'WMS_TEST': '5'
  iTracks: '1',
  WMS: '2',
  iCATS: '3',
  ICE: '4',
  WMS_TEST: '5',
};
const sql = require('mssql')
exports.executeQuery = async (query, params, eConnectionType) => {
  //db connection string
  var dbconfig;
  if (eConnectionType == 5) {
    dbconfig = {
      user: 'wmsuser',
      password: 'userwms',
      server: 'is-srv140',
      database: 'wms',
    };
}
  else if (eConnectionType == 1) {
    dbconfig = {
      user: 'itracksuser',
      password: 'SECure#06',
      server: 'sqlserver01',
      database: 'iTracks',
    };
  }
  else if (eConnectionType == 2) {
    dbconfig = {
      user: 'wmsuser',
      password: 'userwms',
      server: 'is-srv140',
      database: 'wms',
    };
  }

  //create a connection string
  const pool = new sql.ConnectionPool(dbconfig);
  pool.on('error', err => {
    return (err);
  });
  try {
    await pool.connect();
    let result = await pool.request();

    //add parameter 
    for (var i = 0; i < params.length; i++) {
      result = await result.input(params[i].name, params[i].type, params[i].value);
    }
    //execute a query
    result = await result.query(query);
    return result;
  }
  catch (error) {
    return (error);
  }
  finally {
    pool.close();
  }
}


