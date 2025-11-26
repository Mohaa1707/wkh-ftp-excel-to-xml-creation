const path = require('path');
const fs = require('fs');
const util = require('util');
const readFile = util.promisify(fs.readFile);
const stat = util.promisify(fs.stat);
const moment = require('moment');
const Client = require('ssh2-sftp-client');
const axios = require('axios');
const JSZip = require('jszip');
const { glob } = require('glob');
const FormData = require('form-data');
const { NodeSSH } = require('node-ssh');
const request = require('request-promise');
const { spawn } = require('child_process');
const config = require('../config.json');

const ssh = new NodeSSH();

const baseURL = config[process.env.env].base;
const { toolbase } = config[process.env.env];
const { token } = config[process.env.env];

const searchFile = (searchPath, searchPattern) => {
  return new Promise(async (resolve, reject) => {
    try {
      const result = await glob(searchPattern, {
        nodir: true,
        nocase: false,
        cwd: searchPath, // Set the current working directory for the search
        absolute: true, // Return absolute paths of matched files
        ignore: ['node_modules/**'], // Ignore specific directories (optional)
        matchBase: true,
      });
      resolve(result);
    } catch (error) {
      reject(error);
    }
  });
};

// const unzip = zipFilePath => {
//   return new Promise(async (resolve, reject) => {
//     try {
//       const zip = new AdmZip(zipFilePath);
//       zip.extractAllTo(
//         path.join(path.dirname(zipFilePath), path.parse(zipFilePath).name),
//         true,
//       );
//       resolve(true);
//     } catch (error) {
//       reject(error);
//     }
//   });
// };
const unzip = async (filePath, aliasfilename = '', extractinouter = false) => {
  return new Promise(async (resolve, reject) => {
    try {
      const _path = path.dirname(filePath);
      const isExist = fs.existsSync(filePath);
      if (isExist) {
        fs.readFile(filePath, function (err, data) {
          if (!err) {
            const zip = new JSZip();

            let folerToExtract = '';
            if (aliasfilename != '') {
              folerToExtract = path.parse(aliasfilename).name;
            } else {
              folerToExtract = path.parse(filePath).name;
            }
            JSZip.loadAsync(data)
              .then(async function (zip) {
                for (let i = 0; i < Object.keys(zip.files).length; i++) {
                  const filename = Object.keys(zip.files)[i];
                  let dest = '';
                  if (extractinouter) {
                    dest = path.join(_path, filename);
                  } else {
                    dest = path.join(_path, folerToExtract, filename);
                  }
                  if (zip.files[filename].dir == true) {
                    checkDirectorySync(dest);
                  } else {
                    checkDirectorySync(path.dirname(dest));

                    await zip
                      .file(filename)
                      .async('nodebuffer')
                      .then(function (content) {
                        fs.writeFileSync(dest, content);
                      })
                      .catch(err => {
                        reject(false);
                      });
                  }
                }
                resolve(true);
              })
              .catch(err => {
                reject(false);
              });
          } else {
            reject(false);
          }
        });
      } else {
        reject(true);
      }
    } catch (error) {
      console.log(error);
      reject(false);
    }
  });
};

const downloadFileFromSFTP = (remoteFilePath, localFile, ftpinfo) => {
  return new Promise(async (resolve, reject) => {
    try {
      const sftp = new Client();
      const ftpConfig = ftpinfo;
      //delete ftpConfig.ftpPath;
      if (ftpConfig.tryKeyboard) {
        sftp.on(
          'keyboard-interactive',
          (name, instructions, instructionsLang, prompts, finish) => {
            if (
              prompts.length > 0 &&
              prompts[0].prompt.toLowerCase().includes('password')
            ) {
              finish([ftpConfig.password]);
            } else {
              finish(prompts.map(() => ''));
            }
          },
        );
      }
      await sftp.connect(ftpConfig);
      await sftp.fastGet(remoteFilePath, localFile, {
        concurrency: 50,
        chunkSize: 10000,
      });
      await sftp.end();
      resolve(true);
    } catch (error) {
      reject(error);
    }
  });
};
const downloadFileFromSFTP_New = (remoteFilePath, localFile) => {
  return new Promise(async (resolve, reject) => {
    try {
      ssh
        .connect(config)
        .then(() => {
          console.log('Connected to SFTP server');
          return ssh.getFile(localFile, remoteFilePath);
        })
        .then(() => {
          console.log('File downloaded successfully');
          ssh.dispose();
          resolve(true);
        })
        .catch(err => {
          console.error('Error:', err);
          ssh.dispose();
          reject(err);
        });
    } catch (error) {
      reject(error);
    }
  });
};
const deleteDirSync = async folderPath => {
  if (fs.existsSync(folderPath)) {
    fs.readdirSync(folderPath).forEach(file => {
      const curPath = path.join(folderPath, file);
      if (fs.lstatSync(curPath).isDirectory()) {
        deleteDirSync(curPath);
      } else {
        fs.unlinkSync(curPath);
      }
    });
    fs.rmdirSync(folderPath);
  }
  return true;
};

const checkDirectorySync = directory => {
  try {
    fs.statSync(directory);
  } catch (e) {
    fs.mkdirSync(directory, { recursive: true });
  }
};

const waitForTime = time => {
  return new Promise(resolve => {
    setTimeout(() => {
      resolve(true);
    }, time);
  });
};

const isFileGrowingCheck = input => {
  return new Promise(async (resolve, reject) => {
    try {
      let previousFileSize = 0;
      const { ftpinfo, zipName } = input;
      let sftp = new Client();
      const ftpConfig = await getftpConfig(ftpinfo);
      const { ftpPath } = ftpConfig;
      delete ftpConfig.ftpPath;
      if (ftpConfig.tryKeyboard) {
        sftp.on(
          'keyboard-interactive',
          (name, instructions, instructionsLang, prompts, finish) => {
            if (
              prompts.length > 0 &&
              prompts[0].prompt.toLowerCase().includes('password')
            ) {
              finish([ftpConfig.password]);
            } else {
              finish(prompts.map(() => ''));
            }
          },
        );
      }
      await sftp.connect(ftpConfig);
      const pathToSee = path.join(ftpPath, zipName).split('\\').join('/');
      const fileStatus = await sftp.stat(pathToSee);
      previousFileSize = fileStatus.size;
      await waitForTime(1 * 60 * 1000);
      const monitorFile = filePath => {
        return new Promise(async (res, rej) => {
          sftp = new Client();
          if (ftpConfig.tryKeyboard) {
            sftp.on(
              'keyboard-interactive',
              (name, instructions, instructionsLang, prompts, finish) => {
                if (
                  prompts.length > 0 &&
                  prompts[0].prompt.toLowerCase().includes('password')
                ) {
                  finish([ftpConfig.password]);
                } else {
                  finish(prompts.map(() => ''));
                }
              },
            );
          }
          await sftp.connect(ftpConfig);
          sftp
            .stat(filePath)
            .then(stats => {
              res(stats.size != previousFileSize);
            })
            .catch(err => {
              rej(err);
            });
        });
      };
      resolve(await monitorFile(pathToSee));
    } catch (error) {
      reject(error);
    }
  });
};

// const moveFilesToSuccessOrFailure = input => {
//   return new Promise(async (resolve, reject) => {
//     try {
//       const { ftpinfo, zipName, isSuccess } = input;
//       const sftp = new Client();
//       const ftpConfig = await getftpConfig(ftpinfo);
//       const { ftpPath } = ftpConfig;
//       delete ftpConfig.ftpPath;
//       if (ftpConfig.tryKeyboard) {
//         sftp.on(
//           'keyboard-interactive',
//           (name, instructions, instructionsLang, prompts, finish) => {
//             if (
//               prompts.length > 0 &&
//               prompts[0].prompt.toLowerCase().includes('password')
//             ) {
//               finish([ftpConfig.password]);
//             } else {
//               finish(prompts.map(() => ''));
//             }
//           },
//         );
//       }
//       await sftp.connect(ftpConfig);
//       // await sftp.mkdir(
//       //   path.join(ftpPath, isSuccess ? 'Success' : 'Failed'),
//       //   true,
//       // );
//       const source = path.join(ftpPath, zipName).split('\\').join('/');
//       const destincation = path
//         .join(ftpPath, isSuccess ? 'Success' : 'Failed', zipName)
//         .split('\\')
//         .join('/');
//       const isExists = await sftp.exists(source);
//       if (isExists) {
//         await sftp.rename(source, destincation);
//       }
//       sftp.end();
//       resolve(true);
//     } catch (error) {
//       reject(error);
//     }
//   });
// };

const moveFilesToSuccessOrFailure = (ftpInfo, excelName, isSuccess) => {
  return new Promise(async (resolve, reject) => {
    try {
       const sftp = new Client();
       const ftpConfig = ftpInfo;
       const { ftpPath } = ftpConfig;
       console.log('ftpPath:', ftpInfo.ftpPath);
       console.log('ExcelName:', excelName);
       if (!ftpPath || !excelName) {
        throw new Error('ftpPath or excelName is undefined.');
      }
      if (ftpConfig.tryKeyboard) {
        sftp.on(
          'keyboard-interactive',
          (name, instructions, instructionsLang, prompts, finish) => {
            if (
              prompts.length > 0 &&
              prompts[0].prompt.toLowerCase().includes('password')
            ) {
              finish([ftpConfig.password]);
            } else {
              finish(prompts.map(() => ''));
            }
          },
        );
      }
      await sftp.connect(ftpConfig);
      // await sftp.mkdir(
      //   path.join(ftpPath, isSuccess ? 'Success' : 'Failed'),
      //   true,
      // );
      const source = path.join(ftpPath, excelName).split('\\').join('/');
      console.log('source:', source);
      const destination = path
        .join(ftpPath, isSuccess ? 'Success' : 'Failed', excelName)
        .split('\\')
        .join('/');
        console.log('destination:', destination);
      const isExists = await sftp.exists(source);
      if (isExists) {
        await sftp.rename(source, destination);
      }
      sftp.end();
      resolve(true);
    } catch (error) {
      reject(error);
    }
  });
};

const getAllFilesFromFTPPath = ftpinfo => {
  return new Promise(async (resolve, reject) => {
    try {
      const sftp = new Client();
      const ftpConfig = await getftpConfig(ftpinfo);
      const { ftpPath } = ftpConfig;
      delete ftpConfig.ftpPath;
      await sftp.connect(ftpConfig);
      const files = await sftp.list(ftpPath);
      resolve(
        files.filter(x => {
          x.ftpPath = ftpPath;
          return x.type === '-';
        }),
      );
    } catch (error) {
      reject(error);
    }
  });
};

// const getFilesFromFTP = ftpinfo => {
//   return new Promise(async (resolve, reject) => {
//     try {
//       const sftp = new Client();
//       const now = Date.now();
//       const startDate = `${moment(now)
//         .add(-1, 'days')
//         .format('YYYY-MM-DD')}T00:00:00`;
//       const endDate = moment(now)
//         .add(-1, 'minutes')
//         .format('YYYY-MM-DDTHH:mm:ss');
//       const ftpConfig = ftpinfo;
//       const { ftpPath } = ftpConfig;
//       delete ftpConfig.ftpPath;
//       if (ftpConfig.tryKeyboard) {
//         sftp.on(
//           'keyboard-interactive',
//           (name, instructions, instructionsLang, prompts, finish) => {
//             if (
//               prompts.length > 0 &&
//               prompts[0].prompt.toLowerCase().includes('password')
//             ) {
//               finish([ftpConfig.password]);
//             } else {
//               finish(prompts.map(() => ''));
//             }
//           },
//         );
//       }
//       await sftp.connect(ftpConfig);
//       const files = await sftp.list(ftpPath);
//       await sftp.end();
//       const filteredFiles = files.filter(file => {
//         file.ftpPath = ftpPath;
//         const fileCreatedDatetime = moment(
//           new Date(file.modifyTime),
//           'YYYY-MM-DDTHH:mm:ss',
//         );
//         return (
//           fileCreatedDatetime.isBetween(startDate, endDate) &&
//           path.extname(file.name).toLocaleLowerCase() === '.xlsx'
//         );
//       });
//       resolve(filteredFiles);
//     } catch (error) {
//       reject(error);
//     }
//   });
// };

// const objectToFormData = obj => {
//   const formData = new FormData();
//   for (const key in obj) {
//     if (Object.prototype.hasOwnProperty.call(obj, key)) {
//       formData.append(key, obj[key]);
//     }
//   }
//   return formData;
// };

const getFilesFromFTP = ftpinfo => {
  return new Promise(async (resolve, reject) => {
    try {
      const sftp = new Client();
      const ftpConfig = ftpinfo;
      const { ftpPath } = ftpConfig;
      // delete ftpConfig.ftpPath;
      if (ftpConfig.tryKeyboard) {
        sftp.on(
          'keyboard-interactive',
          (name, instructions, instructionsLang, prompts, finish) => {
            if (
              prompts.length > 0 &&
              prompts[0].prompt.toLowerCase().includes('password')
            ) {
              finish([ftpConfig.password]);
            } else {
              finish(prompts.map(() => ''));
            }
          },
        );
      }

      await sftp.connect(ftpConfig);
      const files = await sftp.list(ftpPath);
      await sftp.end();

      const filteredFiles = files.filter(file => {
        file.ftpPath = ftpPath;
        return path.extname(file.name).toLocaleLowerCase() === '.xlsx';
      });

      resolve(filteredFiles);
    } catch (error) {
      reject(error);
    }
  });
};

const objectToFormData = obj => {
  const formData = new FormData();
  try {
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        try {
          formData.append(
            key,
            typeof obj[key] === 'object' ? JSON.stringify(obj[key]) : obj[key],
          );
        } catch (ex) {
          console.error(
            `objectToFormData Error : Key ${key} , ${
              ex.message || JSON.stringify(ex)
            }`,
          );
        }
      }
    }
  } catch (ex) {
    console.error(
      'objectToFormData Error : ',
      ex.message || JSON.stringify(ex),
    );
  }
  return formData;
};

const WorkOrderCreation = WorkOrderdata => {
  return new Promise(async (resolve, reject) => {
    try {
      const data = objectToFormData(WorkOrderdata);
      if (fs.existsSync(WorkOrderdata.zipPath)) {
        data.append('zip', fs.createReadStream(WorkOrderdata.zipPath));
      }
      if (fs.existsSync(WorkOrderdata.xmlPath)) {
        data.append('xml', fs.createReadStream(WorkOrderdata.xmlPath));
      }
      const url = `${baseURL}${config.autoIssueWorkorderCreation}`;
      const out = await axios({
        url,
        method: 'post',
        maxBodyLength: Infinity,
        headers: {
          Authorization: `Bearer ${token}`,
          ...data.getHeaders(),
        },
        data,
      });
      resolve(out.data);
    } catch (error) {
      reject(error);
    }
  });
};

const getftpConfig = ftpinfo => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${baseURL}${config.getftpConfig}${ftpinfo}`;
      const data = await axios({
        method: 'get',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        url,
      });
      resolve(data.data);
    } catch (err) {
      reject(err);
    }
  });
};

const getauditForXmlReader = () => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${baseURL}${config.getauditForXmlReader}`;
      const data = await axios({
        method: 'get',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        url,
      });
      resolve(data.data);
    } catch (err) {
      reject(err);
    }
  });
};

const xltoxml = xlFile => {
  return new Promise(async (resolve, reject) => {
    try {
      const data = new FormData();
      data.append('Excel', fs.createReadStream(xlFile));
      axios
        .request({
          method: 'post',
          maxBodyLength: Infinity,
          url: `${toolbase}${config.xltoxml}`,
          headers: {
            ...data.getHeaders(),
          },
          data,
        })
        .then(response => {
          console.log(JSON.stringify(response.data));
          resolve(response.data);
        })
        .catch(error => {
          reject(error.data);
        });
    } catch (err) {
      reject(err);
    }
  });
};

// function runExecutableAsync(exePath, xmlFilePath) {
//   return new Promise((resolve, reject) => {
//       execFile(exePath, [xmlFilePath], (error, stdout, stderr) => {
//           if (error) {
//               reject(`Error executing the file:\n${stderr || error.message}`);
//               return;
//           }

//           if (stderr) {
//               console.warn('Warning output:', stderr);
//           }

//           resolve(stdout.trim());
//       });
//   });
// }

// const execute = (path, params = []) => {
//   params = params instanceof Array ? params : [params];
//   return new Promise(async (resolve, reject) => {
//       try {
//           let successMsg = '';
//           let errorMsg = '';
//           const process = spawn(path, params);

//           process.stdout.setEncoding('utf8');
//           process.stderr.setEncoding('utf8');

//           process.stdout.on('data', (data) => {
//               successMsg += data.toString().trim();
//           });

//           process.stderr.on('data', (data) => {
//               errorMsg += data.toString().trim();
//           });

//           process.on('close', (code) => {
//               // Check if stderr contains a known benign message
//               if (errorMsg && errorMsg.includes("Process completed...!!!")) {
//                   resolve(successMsg || errorMsg); // Treat as success
//               } else if (errorMsg) {
//                   reject(`Error executing the file: ${errorMsg}`);
//               } else {
//                   resolve(successMsg);
//               }
//           });

//           process.on('error', (err) => {
//               reject(`Process error: ${err.message}`);
//           });
//       } catch (err) {
//           reject(`Unexpected error: ${err.message}`);
//       }
//   });
// };

const execute = (path, params = []) => {
  params = params instanceof Array ? params : [params];
  return new Promise(async (resolve, reject) => {
      try {
          let successMsg = '';
          let errorMsg = '';
          const process = spawn(path, params);

          process.stdout.setEncoding('utf8');
          process.stderr.setEncoding('utf8');

          process.stdout.on('data', (data) => {
              successMsg += data.toString().trim();
          });

          process.stderr.on('data', (data) => {
              errorMsg += data.toString().trim();
          });

          process.on('close', (code) => {
              // Check if stderr contains a known benign message
              if (errorMsg && (errorMsg.includes("Process completed...!!!") || errorMsg.includes("Process Completed Successfully..!!!"))) {
                  resolve(successMsg || errorMsg); // Treat as success
              } else if (errorMsg) {
                  reject(`Error executing the file: ${errorMsg}`);
              } else {
                  resolve(successMsg);
              }
          });

          process.on('error', (err) => {
              reject(`Process error: ${err.message}`);
          });
      } catch (err) {
          reject(`Unexpected error: ${err.message}`);
      }
  });
};


const readXmlContent = async (xmlFile) => {
  try {
    const stats = await stat(xmlFile);
    if (!stats.isFile()) {
      throw new Error('The path provided is not a file.');
    }
    const data = await readFile(xmlFile, 'utf-8');
    return data;
  } catch (err) {
    throw new Error(`Error reading XML file: ${err.message}`);
  }
};

// const readXmlContent = (path, encoding = 'utf-8') => {
//   return new Promise(async (resolve, reject) => {
//       try {
//           const fileSize = (await stat(path)).size;
//           const fileSizeInKB = fileSize / 1000;
//           if (fileSizeInKB < 5000) {
//               const fileContent = await readFile(path, { encoding });
//               resolve(fileContent);
//           } else {
//               reject(`File exceeds maximum limit (max - 1MB)`);
//           }
//       } catch (err) {
//           reject(err);
//       }
//   });
// }




const auditForXmlReader =audit => {
  return new Promise(async (resolve, reject) => {
    try {
      let input = objectToFormData(audit);
      if (audit.zipPath && fs.existsSync(audit.zipPath)) {
        input.append('zip', fs.createReadStream(audit.zipPath));
      } else {
        input = audit;
      }
      const headers = input.getHeaders ? input.getHeaders() : [];
      const url = `${baseURL}${config.auditForXmlReader}`;
      const data = await axios.request({
        method: 'post',
        maxBodyLength: Infinity,
        headers: {
          Authorization: `Bearer ${token}`,
          ...headers,
        },
        url,
        data: input,
      });
      resolve(data.data);
    } catch (err) {
      reject(err);
    }
  });
};

const getEmailReader = () => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${baseURL}${config.getEmailReader}`;
      const data = await axios({
        method: 'post',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        url,
      });
      resolve(data.data);
    } catch (err) {
      reject(err);
    }
  });
};

const autoIncomingFile = (workorderId, files) => {
  return new Promise(async (resolve, reject) => {
    try {
      const data = { workorderId, files };
      const url = `${baseURL}${config.autoIncomingForIssue}`;
      const out = await axios({
        url,
        method: 'post',
        maxBodyLength: Infinity,
        headers: {
          Authorization: `Bearer ${token}`,
        },
        data,
      });
      resolve(out.data);
    } catch (error) {
      error.message = error.response.data.data
        ? error.response.data.data
        : error.response;
      reject(error);
    }
  });
};

const insertCoverArticles = WorkOrderdata => {
  return new Promise(async resolve => {
    try {
      // const data = objectToFormData(WorkOrderdata);
      const data = WorkOrderdata;

      const url = `${baseURL}${config.insertCoverArticle}`;
      const out = await request({
        url,
        method: 'post',
        maxBodyLength: Infinity,
        headers: {
          Authorization: `Bearer ${token}`,

          ...data.getHeaders(),
        },
        body: data,
      });
      resolve(JSON.parse(out));
      // resolve('success');
    } catch (error) {
      resolve({ message: error.message, issuccess: false });
    }
  });
};

const getFileTypeMst = category => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${baseURL}${config.getFileTypeMst}${category}`;
      const data = await axios({
        method: 'get',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        url,
      });
      resolve(data.data);
    } catch (err) {
      reject(err);
    }
  });
};

module.exports = {
  getEmailReader,
  getFilesFromFTP,
  downloadFileFromSFTP,
  checkDirectorySync,
  deleteDirSync,
  WorkOrderCreation,
  searchFile,
  unzip,
  getauditForXmlReader,
  auditForXmlReader,
  downloadFileFromSFTP_New,
  xltoxml,
  execute,
  readXmlContent,
  // readSmallFile,
  autoIncomingFile,
  moveFilesToSuccessOrFailure,
  isFileGrowingCheck,
  getAllFilesFromFTPPath,
  objectToFormData,
  insertCoverArticles,
  getFileTypeMst,
};
