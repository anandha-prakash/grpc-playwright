
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');

// Load proto file
const PROTO_PATH = path.join(__dirname, 'user.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true
});

const userProto = grpc.loadPackageDefinition(packageDefinition).user;

// In-memory data store
const users = new Map();
users.set('1', { user_id: '1', name: 'John Doe', email: 'john@example.com' });
users.set('2', { user_id: '2', name: 'Jane Smith', email: 'jane@example.com' });

// Implement gRPC service methods
function getUser(call, callback) {
  const userId = call.request.user_id;
  const user = users.get(userId);
  
  if (user) {
    callback(null, user);
  } else {
    callback({
      code: grpc.status.NOT_FOUND,
      message: `User with ID ${userId} not found`
    });
  }
}

function createUser(call, callback) {
  const { name, email } = call.request;
  const userId = String(users.size + 1);
  
  const newUser = {
    user_id: userId,
    name: name,
    email: email
  };
  
  users.set(userId, newUser);
  callback(null, newUser);
}

// Create and start gRPC server
function startServer() {
  const server = new grpc.Server();
  
  server.addService(userProto.UserService.service, {
    GetUser: getUser,
    CreateUser: createUser
  });
  
  const PORT = '50051';
  server.bindAsync(
    `0.0.0.0:${PORT}`,
    grpc.ServerCredentials.createInsecure(),
    (err, port) => {
      if (err) {
        console.error('Server error:', err);
        return;
      }
      console.log(`gRPC server running on port ${port}`);
      server.start();
    }
  );
  
  return server;
}

// Start server if run directly
if (require.main === module) {
  startServer();
}

module.exports = { startServer };