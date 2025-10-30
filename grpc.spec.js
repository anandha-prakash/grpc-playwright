const { test, expect } = require('@playwright/test');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');
const { startServer } = require('./server');

let server;
let client;

test.beforeAll(async () => {
  // Start gRPC server
  server = startServer();
  
  // Give server time to start
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Create gRPC client
  const PROTO_PATH = path.join(__dirname, 'user.proto');
  const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true
  });
  
  const userProto = grpc.loadPackageDefinition(packageDefinition).user;
  client = new userProto.UserService(
    'localhost:50051',
    grpc.credentials.createInsecure()
  );
});

test.afterAll(async () => {
  // Close client and server
  if (client) {
    client.close();
  }
  if (server) {
    await new Promise((resolve) => {
      server.tryShutdown(resolve);
    });
  }
});

test.describe('gRPC UserService Tests', () => {
  
  test('should get existing user by ID', async () => {
    const response = await new Promise((resolve, reject) => {
      client.GetUser({ user_id: '1' }, (error, response) => {
        if (error) reject(error);
        else resolve(response);
      });
    });
    
    expect(response.user_id).toBe('1');
    expect(response.name).toBe('John Doe');
    expect(response.email).toBe('john@example.com');
  });
  
  test('should return error for non-existent user', async () => {
    try {
      await new Promise((resolve, reject) => {
        client.GetUser({ user_id: '999' }, (error, response) => {
          if (error) reject(error);
          else resolve(response);
        });
      });
      // Should not reach here
      expect(true).toBe(false);
    } catch (error) {
      expect(error.code).toBe(grpc.status.NOT_FOUND);
      expect(error.message).toContain('User with ID 999 not found');
    }
  });
  
  test('should create a new user', async () => {
    const newUser = {
      name: 'Alice Johnson',
      email: 'alice@example.com'
    };
    
    const response = await new Promise((resolve, reject) => {
      client.CreateUser(newUser, (error, response) => {
        if (error) reject(error);
        else resolve(response);
      });
    });
    
    expect(response.user_id).toBeDefined();
    expect(response.name).toBe('Alice Johnson');
    expect(response.email).toBe('alice@example.com');
    
    // Verify user was created by fetching it
    const getResponse = await new Promise((resolve, reject) => {
      client.GetUser({ user_id: response.user_id }, (error, response) => {
        if (error) reject(error);
        else resolve(response);
      });
    });
    
    expect(getResponse.name).toBe('Alice Johnson');
  });
  
  test('should handle multiple concurrent requests', async () => {
    const requests = [
      new Promise((resolve, reject) => {
        client.GetUser({ user_id: '1' }, (error, response) => {
          if (error) reject(error);
          else resolve(response);
        });
      }),
      new Promise((resolve, reject) => {
        client.GetUser({ user_id: '2' }, (error, response) => {
          if (error) reject(error);
          else resolve(response);
        });
      }),
      new Promise((resolve, reject) => {
        client.CreateUser(
          { name: 'Bob Wilson', email: 'bob@example.com' },
          (error, response) => {
            if (error) reject(error);
            else resolve(response);
          }
        );
      })
    ];
    
    const responses = await Promise.all(requests);
    
    expect(responses[0].user_id).toBe('1');
    expect(responses[1].user_id).toBe('2');
    expect(responses[2].name).toBe('Bob Wilson');
  });
});
